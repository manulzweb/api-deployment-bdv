import { ConflictException, Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { GenericContainer, Wait } from 'testcontainers';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PrismaModule } from '../src/database/prisma.module.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { AcademicPeriodsModule } from '../src/modules/academic-periods/academic-periods.module.js';
import { createPeriodSchema } from '../src/modules/academic-periods/schemas/create-period.schema.js';
import { AcademicPeriodsService } from '../src/modules/academic-periods/services/academic-periods.service.js';
import { PeriodIesService } from '../src/modules/academic-periods/services/period-ies.service.js';
import { PeriodLifecycleService } from '../src/modules/academic-periods/services/period-lifecycle.service.js';
import { AuditModule } from '../src/modules/audit/audit.module.js';
import { AuditService } from '../src/modules/audit/audit.service.js';
import { ScopeService } from '../src/modules/auth/index.js';
import { IesModule } from '../src/modules/ies/ies.module.js';
import { IesService } from '../src/modules/ies/ies.service.js';
import { createIesSchema } from '../src/modules/ies/schemas/create-ies.schema.js';
import { adminUser } from './support/users.js';

/** The admin reaches every IES; the scope rules have their own tests. */
@Global()
@Module({
  providers: [
    { provide: ScopeService, useValue: { assertIesAccess: () => undefined } },
  ],
  exports: [ScopeService],
})
class GlobalScopeModule {}

describe('IES and academic periods on PostgreSQL (integration)', () => {
  let container: Awaited<ReturnType<GenericContainer['start']>>;
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let ies: IesService;

  beforeAll(async () => {
    const password = randomBytes(16).toString('hex');
    container = await new GenericContainer('postgres:16-alpine')
      .withEnvironment({ POSTGRES_PASSWORD: password })
      .withExposedPorts(5432)
      .withWaitStrategy(
        Wait.forLogMessage('database system is ready to accept connections', 2),
      )
      .start();
    const databaseUrl = `postgres://postgres:${password}@${container.getHost()}:${container.getMappedPort(5432)}/postgres`;
    execSync('npx prisma migrate deploy', {
      env: { ...process.env, DATABASE_URL: databaseUrl },
      stdio: 'ignore',
    });

    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [() => ({ DATABASE_URL: databaseUrl })],
        }),
        PrismaModule,
        AuditModule,
        GlobalScopeModule,
        IesModule,
        AcademicPeriodsModule,
      ],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    ies = moduleRef.get(IesService);
  });

  afterAll(async () => {
    await moduleRef?.close();
    await container?.stop();
  });

  const newIes = (taxId: string) =>
    ies.create(
      createIesSchema.parse({ name: 'Universidad', taxId }),
      adminUser,
    );

  it('stores an IES and its audit row in the same database', async () => {
    const created = await newIes('890102257-3');

    await expect(ies.findOne(created.id, adminUser)).resolves.toMatchObject({
      taxId: '890102257-3',
      status: 'DRAFT',
    });
    await expect(
      prisma.auditLog.findMany({ where: { entityId: created.id } }),
    ).resolves.toMatchObject([
      {
        action: 'CREATE',
        entity: 'ies',
        userId: adminUser.id,
        userRole: adminUser.role,
      },
    ]);
  });

  it('treats tax ids that differ only in case as the same', async () => {
    await newIes('900-abc');

    await expect(newIes('900-ABC')).rejects.toBeInstanceOf(ConflictException);
  });

  it('answers 409, not 500, when two requests register the same data at once', async () => {
    const periods = moduleRef.get(AcademicPeriodsService);
    const newPeriod = () =>
      periods.create(
        createPeriodSchema.parse({
          code: '2030-race',
          startDate: '2030-01-15',
          endDate: '2030-06-30',
          gradeDeadline: '2030-06-15',
        }),
        adminUser,
      );

    for (const register of [() => newIes('race-1'), newPeriod]) {
      const results = await Promise.allSettled([register(), register()]);

      expect(results.map(({ status }) => status).sort()).toEqual([
        'fulfilled',
        'rejected',
      ]);
      const failure = results.find(({ status }) => status === 'rejected');
      expect((failure as PromiseRejectedResult).reason).toBeInstanceOf(
        ConflictException,
      );
    }
    await expect(
      prisma.ies.count({ where: { taxId: 'RACE-1' } }),
    ).resolves.toBe(1);
  });

  it('rolls the change back when the audit row cannot be written', async () => {
    const audit = moduleRef.get(AuditService);
    const failure = vi
      .spyOn(audit, 'record')
      .mockRejectedValueOnce(new Error('audit log unavailable'));

    await expect(newIes('rollback-1')).rejects.toThrow('audit log unavailable');
    await expect(
      prisma.ies.count({ where: { taxId: 'ROLLBACK-1' } }),
    ).resolves.toBe(0);
    failure.mockRestore();
  });

  it('keeps the calendar, the extension and the grade window', async () => {
    const institution = await newIes('860-period');
    const periods = moduleRef.get(AcademicPeriodsService);
    const lifecycle = moduleRef.get(PeriodLifecycleService);
    const periodIes = moduleRef.get(PeriodIesService);

    const created = await periods.create(
      createPeriodSchema.parse({
        code: '2027-01',
        startDate: '2027-01-15',
        endDate: '2027-06-30',
        gradeDeadline: '2027-06-15',
        gradeCutoffWindows: [
          { name: 'First cut', startDate: '2027-02-01', endDate: '2027-03-01' },
        ],
      }),
      adminUser,
    );
    await lifecycle.open(created.id, adminUser);
    const key = { periodId: created.id, iesId: institution.id };
    await periodIes.extendDeadline(
      key,
      { newDeadline: new Date('2027-06-25T23:59:59-05:00'), reason: 'Request' },
      adminUser,
    );

    const stored = await periods.findOne(created.id);
    expect(stored.status).toBe('OPEN');
    expect(stored.gradeCutoffWindows[0].startDate).toEqual(
      new Date('2027-02-01T00:00:00-05:00'),
    );
    await expect(
      periodIes.canWriteGrades(key, new Date('2027-06-20T12:00:00-05:00')),
    ).resolves.toBe(true);
    await expect(
      periods.create(
        createPeriodSchema.parse({
          code: '2027-01',
          startDate: '2027-07-15',
          endDate: '2027-12-15',
          gradeDeadline: '2027-12-01',
        }),
        adminUser,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      prisma.auditLog.count({ where: { entity: 'period_ies_configs' } }),
    ).resolves.toBe(1);
  });
});
