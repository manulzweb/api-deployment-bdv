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
      expect(sheet.match(/<row>/g)).toHaveLength(
        Number(found.export.rowCount) + 3,
      );
      if (reportType === ReportType.GRADES) {
        expect(found.export.rowCount).toBeGreaterThan(20);
      }
      expect(await db.auditLog.count({ where: { entityId: created.id } })).toBe(
        1,
      );
    }
  } finally {
    await db.$disconnect();
    await pool.end();
  }
});
