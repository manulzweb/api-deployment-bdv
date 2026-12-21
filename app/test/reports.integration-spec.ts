import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { ConfigService } from '@nestjs/config';
import { GenericContainer, Wait } from 'testcontainers';
import { expect, it } from 'vitest';
import { DatabasePool } from '../src/database/database-pool.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { PrismaAuditLogger } from '../src/database/prisma-audit-logger.js';
import { ReportsDao } from '../src/modules/reports/dao/reports.dao.js';
import { adminUser, operatorOf } from './support/users.js';
import { Test } from '@nestjs/testing';
import { AuthorizationModule } from '@nestjs/authorization';
import { ScopeService } from '../src/modules/auth/index.js';
import { DashboardService } from '../src/modules/dashboard/dashboard.service.js';
// cspell:words fflate
import { strFromU8, unzipSync } from 'fflate';
import { workbook } from '../src/modules/reports/mapper/workbook.js';
it('continues on a new sheet without dropping rows or interpreting formulas', () => {
  const book = workbook({ reportType: 'GRADES' }, 'Admin', 1);
  for (const name of ['=first', 'second'])
    book.add([name, ...Array<null>(20).fill(null)]);
  const result = book.finish();
  const files = unzipSync(result.bytes);
  expect(result.count).toBe(2);
  expect(strFromU8(files['xl/worksheets/sheet1.xml'])).toContain("'=first");
  expect(strFromU8(files['xl/worksheets/sheet2.xml'])).toContain('second');
  expect(files['xl/media/image1.png']).toBeDefined();
  expect(strFromU8(files['xl/workbook.xml'])).toContain('sheetId="2"');
});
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
    const dao = new ReportsDao(db, new PrismaAuditLogger(db));
    const owner = await db.user.findFirstOrThrow({ where: { role: 'ADMIN' } });
    const user = { ...adminUser, id: owner.id };
    const moduleRef = await Test.createTestingModule({
      imports: [AuthorizationModule.forRoot()],
      providers: [ScopeService],
    }).compile();
    const dashboard = new DashboardService(db, moduleRef.get(ScopeService));
    const overall = await dashboard.analytics({}, user);
    expect(overall.beneficiaries.total).toBeGreaterThan(20);
    expect(overall.byInstitution.reduce((n, i) => n + i.beneficiaries, 0)).toBe(
      overall.beneficiaries.total,
    );
    const first = overall.byInstitution[0];
    for (const ies of overall.byInstitution) {
      expect(Object.values(ies.riskByLevel).reduce((n, v) => n + v, 0)).toBe(
        ies.beneficiaries,
      );
      expect(ies.highRisk).toBe(ies.riskByLevel.HIGH ?? 0);
    }
    const operator = operatorOf(first.iesId);
    expect((await dashboard.analytics({}, operator)).byInstitution).toEqual([
      first,
    ]);
    await expect(
      dashboard.analytics({ iesId: 'foreign' }, operator),
    ).rejects.toThrow();
    await moduleRef.close();
    for (const reportType of [
      'COMPLIANCE',
      'GRADES',
      'RISK',
      'CONDONATION_PLANS',
    ] as const) {
      const job = await dao.create(user, { reportType });
      const lease = await dao.claim();
      expect(lease.id).toBe(job.id);
      await dao.render(lease);
      expect(await dao.find(job.id, adminUser, true)).toBeUndefined();
      const row = await dao.find(job.id, user, true);
      expect(row.status).toBe('READY');
      const sheet = strFromU8(
        unzipSync(row.bytes ?? new Uint8Array())['xl/worksheets/sheet1.xml'],
      );
      expect(sheet.match(/<row>/g)).toHaveLength(Number(row.rowCount) + 3);
      if (reportType === 'GRADES') expect(row.rowCount).toBeGreaterThan(20);
      expect(await db.auditLog.count({ where: { entityId: job.id } })).toBe(1);
    }
  } finally {
    await db.$disconnect();
    await pool.end();
  }
});
