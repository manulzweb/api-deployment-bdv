import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buffer } from 'node:stream/consumers';
import { ConfigService } from '@nestjs/config';
import { GenericContainer, Wait } from 'testcontainers';
import { expect, it } from 'vitest';
import { DatabasePool } from '../../../src/database/database-pool.js';
import { PrismaService } from '../../../src/database/prisma.service.js';
import { PrismaAuditLogger } from '../../../src/database/prisma-audit-logger.js';
// cspell:words fflate
import { strFromU8, unzipSync } from 'fflate';
import {
  ReportExportStatus,
  ReportType,
  Role,
} from '../../../src/common/enums/index.js';
import { PrismaReportDataDao } from '../../../src/modules/reports/dao/prisma-report-data.dao.js';
import { PrismaReportExportDao } from '../../../src/modules/reports/dao/prisma-report-export.dao.js';
import { REPORT_COLUMNS } from '../../../src/modules/reports/mapper/report-columns.js';
import { REPORT_STORAGE_DIR_ENV } from '../../../src/config/report-exports.js';
import { LocalReportFileStorage } from '../../../src/modules/storage/local-report-file-storage.js';
import { adminUser } from '../../helpers/users.js';
import { ReportExportQueryService } from '../../../src/modules/reports/services/report-export-query.service.js';
import { PrismaTransactionRunner } from '../../../src/database/prisma-transaction-runner.js';
import { ReportExportRunner } from '../../../src/modules/reports/services/report-export-runner.service.js';

/** Fails the test when a value the flow needs is missing. */
function required<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined)
    throw new Error(`Missing ${what}.`);
  return value;
}

it('exports all filtered rows with real migrations, owner isolation and audit', async () => {
  const password = randomBytes(16).toString('hex');
  await using container = await new GenericContainer('postgres:16-alpine')
    .withEnvironment({ POSTGRES_PASSWORD: password })
    .withExposedPorts(5432)
    .withWaitStrategy(
      Wait.forLogMessage('database system is ready to accept connections', 2),
    )
    .start();
  const url = `postgres://postgres:${password}@${container.getHost()}:${container.getMappedPort(5432)}/postgres`;
  const env = {
    ...process.env,
    NODE_ENV: 'test',
    DATABASE_URL: url,
    SEED_PASSWORD: password,
  };
  const run = (...args: string[]) =>
    execFileSync(process.execPath, args, { env, stdio: 'pipe' });
  run(
    createRequire(import.meta.url).resolve('prisma/build/index.js'),
    'migrate',
    'deploy',
  );
  run('test/setup/database-fixture.ts');
  const pool = new DatabasePool(new ConfigService({ DATABASE_URL: url }));
  const db = new PrismaService(pool);
  const reportRoot = await mkdtemp(join(tmpdir(), 'bdv-report-it-'));
  const files = new LocalReportFileStorage(
    new ConfigService({ [REPORT_STORAGE_DIR_ENV]: reportRoot }),
  );
  try {
    // Extend the isolated test database beyond one page of grades.
    await db.$executeRaw`
      INSERT INTO ies_demo_active.beneficiaries
        (id, full_name, document_number, email, phone, origin_school, program_id,
         current_semester, admission_date, cohort_year, updated_at)
      SELECT 'report-' || n, 'Student ' || n, (1100000000+n)::text,
             'report' || n || '@example.com', phone, origin_school, program_id,
             current_semester, admission_date, cohort_year, now()
      FROM ies_demo_active.beneficiaries CROSS JOIN generate_series(1, 20) n
      WHERE document_number='1000000001'`;
    await db.$executeRaw`
      INSERT INTO ies_demo_active.tracking_records
        (id, beneficiary_id, period_id, program_id, semester, version_id,
         estimated_grade, final_grade, normalized_grade, updated_at)
      SELECT b.id, b.id, a.from_period_id, b.program_id, 1, a.version_id, 4, 4, 80, now()
      FROM ies_demo_active.beneficiaries b CROSS JOIN public.ies_grading_models a`;
    await db.$executeRaw`
      INSERT INTO ies_demo_active.cutoff_grades
        (id, tracking_record_id, component_id, grade, graded_on, status, submitted_at, updated_at)
      SELECT t.id || '-' || c.position, t.id, c.id, 4, '2026-09-01', 'SUBMITTED', now(), now()
      FROM ies_demo_active.tracking_records t
      JOIN public.grading_model_components c ON c.version_id=t.version_id`;
    await db.$executeRaw`
      INSERT INTO ies_demo_active.condonation_plans
        (id, beneficiary_id, period_id, modality, year, duration_value, duration_unit,
         start_date, end_date, created_by_id, updated_at)
      SELECT t.id, t.beneficiary_id, t.period_id, 'Service', 2026, 40, 'HOURS',
             '2026-08-01', '2026-12-20', u.id, now()
      FROM ies_demo_active.tracking_records t CROSS JOIN public."user" u
      WHERE u.email='operator.active@example.com'`;
    const exports = new PrismaReportExportDao(db);
    const runner = new ReportExportRunner(
      exports,
      new PrismaReportDataDao(db),
      new PrismaAuditLogger(db),
      files,
    );
    const admin = await db.user.findFirstOrThrow({ where: { role: 'ADMIN' } });
    const owner = { id: admin.id, role: Role.ADMIN, iesId: null };
    const stranger = { ...owner, id: 'another-user' };
    for (const reportType of Object.values(ReportType)) {
      const created = required(
        await exports.create(owner, { reportType }),
        'created export',
      );
      const lease = required(await exports.claim(created.id), 'lease');
      expect(lease.id).toBe(created.id);
      await runner.run(lease);
      expect(
        await exports.findOwnedForDownload(created.id, stranger),
      ).toBeNull();
      const found = required(
        await exports.findOwnedForDownload(created.id, owner),
        'ready export',
      );
      expect(found.export.status).toBe(ReportExportStatus.READY);
      expect(found.downloadable).toBe(true);
      // The workbook is on the volume, not in the database.
      const bytes = new Uint8Array(await buffer(await files.open(created.id)));
      const sheet = strFromU8(unzipSync(bytes)['xl/worksheets/sheet1.xml']);
      // Title, generation, filters and column names, then the rows.
      expect(sheet.match(/<row r=/g)).toHaveLength(
        Number(found.export.rowCount) + 4,
      );
      if (reportType === ReportType.GRADES) {
        expect(found.export.rowCount).toBeGreaterThan(20);
      }
      expect(await db.auditLog.count({ where: { entityId: created.id } })).toBe(
        1,
      );
    }

    // Every download of a ready file leaves an entry with the hash of the file.
    const ready = required(
      (await exports.list(owner, { page: 1, limit: 1 })).data[0],
      'ready export',
    );
    const queries = new ReportExportQueryService(
      exports,
      new PrismaTransactionRunner(db),
      new PrismaAuditLogger(db),
      files,
    );
    const adminOwner = { ...adminUser, id: owner.id };
    const served = await queries.download(ready.id, adminOwner);
    expect(
      await db.auditLog.count({
        where: { entityId: ready.id, action: 'REPORT_DOWNLOAD' },
      }),
    ).toBe(1);

    // Delivered: the file is deleted, the export is marked and a second
    // download is refused.
    expect((await buffer(served.stream)).subarray(0, 2).toString()).toBe('PK');
    await queries.delivered(ready.id);
    expect(await readdir(reportRoot)).not.toContain(`${ready.id}.xlsx`);
    expect(
      required(await exports.findOwned(ready.id, owner), 'export').status,
    ).toBe(ReportExportStatus.DELIVERED);
    await expect(queries.download(ready.id, adminOwner)).rejects.toThrow(
      'Report already downloaded.',
    );
    // The file is no longer a column of the table.
    expect(
      await db.$queryRaw`SELECT 1 FROM information_schema.columns WHERE table_name='report_exports' AND column_name='file_data'`,
    ).toHaveLength(0);

    // DATE columns keep their day whatever the time zone of the session.
    const data = new PrismaReportDataDao(db);
    const planRows: unknown[][] = [];
    await data.runInSnapshot(async (tx) => {
      await (tx as typeof db).$executeRaw`SET LOCAL TIME ZONE 'UTC'`;
      await data.readRows(
        { reportType: ReportType.CONDONATION_PLANS },
        tx,
        (rows) => planRows.push(...rows),
      );
    });
    const stored = await db.$queryRaw<{ dates: string[] }[]>`
      SELECT array_agg(DISTINCT to_char(start_date,'YYYY-MM-DD')) AS dates
      FROM public.v_condonation_plans`;
    const startDateColumn = REPORT_COLUMNS[
      ReportType.CONDONATION_PLANS
    ].findIndex(({ header }) => header === 'Fecha inicial');
    expect(new Set(planRows.map((row) => row[startDateColumn]))).toEqual(
      new Set(stored[0]?.dates),
    );

    // The SQL gives each column its value: the risk report repeats the cutoffs
    // of the grades report, and compliance adds the normalized grade.
    const rowsOf = async (reportType: ReportType) => {
      const rows: unknown[][] = [];
      await data.runInSnapshot((tx) =>
        data.readRows({ reportType }, tx, (batch) => rows.push(...batch)),
      );
      // By document and period, the second and seventh columns.
      return new Map(
        rows.map((row) => [
          `${String(row[1])} ${String(row[6])}`,
          Object.fromEntries(
            REPORT_COLUMNS[reportType].map(({ header }, i) => [header, row[i]]),
          ),
        ]),
      );
    };
    const grades = await rowsOf(ReportType.GRADES);
    const risk = await rowsOf(ReportType.RISK);
    const compliance = await rowsOf(ReportType.COMPLIANCE);
    const shared = ['Corte 1', 'Corte 2', 'Corte 3', 'Corte 4', 'Nota final'];
    for (const [key, row] of grades) {
      for (const header of shared) {
        expect(risk.get(key)?.[header]).toEqual(row[header]);
      }
      expect(compliance.get(key)?.['Nota normalizada']).toEqual(
        row['Nota normalizada'],
      );
    }
    expect([...grades.values()].some((row) => row['Corte 1'] !== null)).toBe(
      true,
    );
    for (const row of compliance.values()) {
      const dates = String(row['Fechas de los autorreportes'] ?? '');
      expect(dates.match(/\d{2}\/\d{2}\/\d{4}/g) ?? []).toHaveLength(
        Number(row['Autorreportes']),
      );
    }

    // A released export can be taken again; one being generated cannot.
    const retried = required(
      await exports.create(owner, { reportType: ReportType.RISK }),
      'retried export',
    );
    const first = required(await exports.claim(retried.id), 'first attempt');
    expect(first.attempts).toBe(1);
    expect(await exports.claim(retried.id)).toBeNull();
    expect(await exports.findClaimableIds()).toEqual([]);
    await exports.release(first);
    expect(await exports.findClaimableIds()).toEqual([retried.id]);
    const second = required(await exports.claim(retried.id), 'second attempt');
    expect(second).toMatchObject({ id: first.id, attempts: 2 });
    // A crash: the lease runs out and the export is queued again.
    await db.$executeRaw`UPDATE public.report_exports SET started_at=now()-interval '1 hour' WHERE id=${retried.id}`;
    expect(await exports.findClaimableIds()).toEqual([retried.id]);
  } finally {
    await rm(reportRoot, { recursive: true, force: true });
    await db.$disconnect();
    await pool.end();
  }
});
