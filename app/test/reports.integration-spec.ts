import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { ConfigService } from '@nestjs/config';
import { GenericContainer, Wait } from 'testcontainers';
import { expect, it } from 'vitest';
import { DatabasePool } from '../src/database/database-pool.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { PrismaAuditLogger } from '../src/database/prisma-audit-logger.js';
// cspell:words fflate
import { strFromU8, unzipSync } from 'fflate';
import {
  ReportExportStatus,
  ReportType,
  Role,
} from '../src/common/enums/index.js';
import { PrismaReportDataDao } from '../src/modules/reports/dao/prisma-report-data.dao.js';
import { PrismaReportExportDao } from '../src/modules/reports/dao/prisma-report-export.dao.js';
import { REPORT_COLUMNS } from '../src/modules/reports/mapper/report-columns.js';
import { adminUser } from './support/users.js';
import { ReportExportQueryService } from '../src/modules/reports/services/report-export-query.service.js';
import { PrismaTransactionRunner } from '../src/database/prisma-transaction-runner.js';
import { ReportExportRunner } from '../src/modules/reports/services/report-export-runner.service.js';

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
  run('prisma/seed.ts');
  const pool = new DatabasePool(new ConfigService({ DATABASE_URL: url }));
  const db = new PrismaService(pool);
  try {
    const exports = new PrismaReportExportDao(db);
    const runner = new ReportExportRunner(
      exports,
      new PrismaReportDataDao(db),
      new PrismaAuditLogger(db),
    );
    const admin = await db.user.findFirstOrThrow({ where: { role: 'ADMIN' } });
    const owner = { id: admin.id, role: Role.ADMIN, iesId: null };
    const stranger = { ...owner, id: 'another-user' };
    for (const reportType of Object.values(ReportType)) {
      const created = required(
        await exports.create(owner, { reportType }),
        'created export',
      );
      const lease = required(await exports.claimNext(), 'lease');
      expect(lease.id).toBe(created.id);
      await runner.run(lease);
      expect(await exports.findOwnedWithFile(created.id, stranger)).toBeNull();
      const found = required(
        await exports.findOwnedWithFile(created.id, owner),
        'ready export',
      );
      expect(found.export.status).toBe(ReportExportStatus.READY);
      const sheet = strFromU8(
        unzipSync(required(found.bytes, 'file'))['xl/worksheets/sheet1.xml'],
      );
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
    );
    await queries.download(ready.id, { ...adminUser, id: owner.id });
    expect(
      await db.auditLog.count({
        where: { entityId: ready.id, action: 'REPORT_DOWNLOAD' },
      }),
    ).toBe(1);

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

    // A transient failure waits before the export can be taken again.
    await exports.create(owner, { reportType: ReportType.RISK });
    const first = required(await exports.claimNext(), 'first attempt');
    expect(first.attempts).toBe(1);
    await exports.retryLater(first, 60_000);
    expect(await exports.claimNext()).toBeNull();
    await db.$executeRaw`UPDATE public.report_exports SET available_at=now() WHERE id=${first.id}`;
    const second = required(await exports.claimNext(), 'second attempt');
    expect(second).toMatchObject({ id: first.id, attempts: 2 });
  } finally {
    await db.$disconnect();
    await pool.end();
  }
});
