import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import type { INestApplicationContext } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthorizationModule } from '@nestjs/authorization';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import {
  GenericContainer,
  type StartedTestContainer,
  Wait,
} from 'testcontainers';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BeneficiaryStatus } from '../src/common/enums/index.js';
import { AccessPolicy } from '../src/common/guards/access.policy.js';
import { AuditLogger } from '../src/common/ports/audit-logger.js';
import { TenantTransactionRunner } from '../src/common/ports/tenant-transaction-runner.js';
import { PrismaModule } from '../src/database/prisma.module.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { TenantPrismaService } from '../src/database/tenant-prisma.service.js';
import {
  DuplicateDocumentNumberError,
  StaleBeneficiaryStatusError,
} from '../src/modules/beneficiaries/dao/beneficiary.dao.js';
import { BeneficiariesService } from '../src/modules/beneficiaries/beneficiaries.service.js';
import { PrismaBeneficiaryDao } from '../src/modules/beneficiaries/dao/prisma-beneficiary.dao.js';
import { StudentEmailUniqueViolationError } from '../src/modules/beneficiaries/dao/student-account.dao.js';
import { PrismaStudentAccountDao } from '../src/modules/beneficiaries/dao/prisma-student-account.dao.js';
import type { AccountInvitation } from '../src/modules/users/account-invitation.js';
import { ScopeService } from '../src/modules/auth/index.js';
import {
  FakeProgramDirectory,
  reference,
} from './support/beneficiary-fakes.js';
import { adminUser } from './support/users.js';

const ROOT = resolve(import.meta.dirname, '..');
const PRISMA_CLI = createRequire(import.meta.url).resolve(
  'prisma/build/index.js',
);

const IES_A = 'ies-beneficiaries-a';
const IES_B = 'ies-beneficiaries-b';
const SCHEMA_A = 'ies_test_beneficiaries_a';
const SCHEMA_B = 'ies_test_beneficiaries_b';
const PROGRAM_A = 'program-beneficiaries-a';
const PROGRAM_B = 'program-beneficiaries-b';
const CHANGED_BY = 'test-user';

let container: StartedTestContainer;
let databaseUrl: string;
let db: pg.Pool;
let app: INestApplicationContext;
let prisma: PrismaService;
let tenants: TenantPrismaService;
let transactions: TenantTransactionRunner;
let dao: PrismaBeneficiaryDao;
let studentAccounts: PrismaStudentAccountDao;
const invitations: Array<{ id: string; email: string; name: string }> = [];

function run(args: string[]): void {
  execFileSync(process.execPath, args, {
    cwd: ROOT,
    stdio: 'pipe',
    env: { ...process.env, NODE_ENV: 'test', DATABASE_URL: databaseUrl },
  });
}

function registrationData(
  documentNumber: string,
  iesId: string,
  programId: string,
) {
  return {
    iesId,
    fullName: 'Test Beneficiary',
    documentNumber,
    email: `${documentNumber}@example.com`,
    phone: '3000000000',
    originSchool: 'Test School',
    programId,
    currentSemester: 1,
    admissionDate: '2026-02-01',
    cohortYear: 2026,
  };
}

const newBeneficiary = (...args: Parameters<typeof registrationData>) => ({
  ...registrationData(...args),
  status: BeneficiaryStatus.ACTIVE,
  changedById: CHANGED_BY,
});

describe('PrismaBeneficiaryDao (integration)', () => {
  beforeAll(async () => {
    const password = randomBytes(16).toString('hex');
    container = await new GenericContainer('postgres:16-alpine')
      .withEnvironment({ POSTGRES_PASSWORD: password })
      .withExposedPorts(5432)
      .withWaitStrategy(
        Wait.forLogMessage('database system is ready to accept connections', 2),
      )
      .start();
    databaseUrl = `postgres://postgres:${password}@${container.getHost()}:${container.getMappedPort(5432)}/postgres`;
    db = new pg.Pool({ connectionString: databaseUrl });

    run([PRISMA_CLI, 'migrate', 'deploy']);
    await db.query(
      `INSERT INTO public."user"
         (id, name, email, "emailVerified", role, status, "createdAt", "updatedAt")
       VALUES ($1, 'Test User', 'test-user@example.com', true, 'ADMIN', 'ACTIVE', now(), now())`,
      [CHANGED_BY],
    );
    await db.query(
      `INSERT INTO public.ies (id, name, tax_id, schema_name, updated_at) VALUES
         ($1, 'Beneficiaries A', '910000001-1', $3, now()),
         ($2, 'Beneficiaries B', '910000002-2', $4, now())`,
      [IES_A, IES_B, SCHEMA_A, SCHEMA_B],
    );
    await db.query(
      `INSERT INTO public.programs
         (id, ies_id, name, duration_semesters, schedule, updated_at) VALUES
         ($1, $3, 'Program A', 10, 'DAY', now()),
         ($2, $4, 'Program B', 10, 'DAY', now())`,
      [PROGRAM_A, PROGRAM_B, IES_A, IES_B],
    );
    run(['scripts/migrate-tenants.ts']);

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          skipProcessEnv: true,
          load: [() => ({ DATABASE_URL: databaseUrl })],
        }),
        AuthorizationModule.forRoot(),
        PrismaModule,
      ],
      providers: [AccessPolicy, ScopeService],
    }).compile();
    app = await moduleRef.init();
    prisma = app.get(PrismaService);
    tenants = app.get(TenantPrismaService);
    transactions = app.get(TenantTransactionRunner);
    dao = new PrismaBeneficiaryDao(prisma, tenants);
    studentAccounts = new PrismaStudentAccountDao(prisma);
  }, 300_000);

  afterAll(async () => {
    await app?.close();
    await db?.end();
    await container?.stop();
  });

  it('creates the first history row and the public index entry', async () => {
    const created = await dao.create(
      newBeneficiary('5100000001', IES_A, PROGRAM_A),
    );

    expect(created).toMatchObject({
      iesId: IES_A,
      admissionDate: '2026-02-01',
      status: BeneficiaryStatus.ACTIVE,
    });
    const entry = await prisma.beneficiaryIndex.findUnique({
      where: { documentNumber: '5100000001' },
    });
    expect(entry).toMatchObject({ iesId: IES_A, beneficiaryId: created.id });

    const tenant = await tenants.forIes(IES_A);
    const history = await tenant.beneficiaryStatusHistory.findMany({
      where: { beneficiaryId: created.id },
    });
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      previousStatus: null,
      newStatus: BeneficiaryStatus.ACTIVE,
      reason: 'Initial registration',
      changedById: CHANGED_BY,
    });
    expect(history[0]?.effectiveDate.toISOString().slice(0, 10)).toBe(
      '2026-02-01',
    );
  });

  it('keeps the schemas isolated and resolves the IES from the index', async () => {
    const inA = await dao.create(
      newBeneficiary('5100000002', IES_A, PROGRAM_A),
    );
    const inB = await dao.create(
      newBeneficiary('5100000003', IES_B, PROGRAM_B),
    );

    await expect(dao.findById(inA.id)).resolves.toMatchObject({ iesId: IES_A });
    await expect(dao.findById(inB.id)).resolves.toMatchObject({ iesId: IES_B });
    await expect(
      dao.findById(randomBytes(16).toString('hex')),
    ).resolves.toBeNull();

    const tenantA = await tenants.forIes(IES_A);
    await expect(
      tenantA.beneficiary.findUnique({ where: { id: inB.id } }),
    ).resolves.toBeNull();
  });

  it('rejects a document already registered in another IES', async () => {
    await dao.create(newBeneficiary('5100000004', IES_A, PROGRAM_A));

    await expect(
      dao.create(newBeneficiary('5100000004', IES_B, PROGRAM_B)),
    ).rejects.toThrow(DuplicateDocumentNumberError);
    await expect(dao.isDocumentNumberRegistered('5100000004')).resolves.toBe(
      true,
    );
  });

  it('writes one history row when two status changes race', async () => {
    const created = await dao.create(
      newBeneficiary('5100000005', IES_A, PROGRAM_A),
    );
    const change = {
      previousStatus: BeneficiaryStatus.ACTIVE,
      newStatus: BeneficiaryStatus.SUSPENDED,
      reason: 'Academic suspension',
      effectiveDate: '2026-12-11',
      changedById: CHANGED_BY,
    };

    const outcomes = await Promise.allSettled([
      transactions.run(IES_A, (tx) => dao.changeStatus(created.id, change, tx)),
      transactions.run(IES_A, (tx) => dao.changeStatus(created.id, change, tx)),
    ]);
    const succeeded = outcomes.filter(({ status }) => status === 'fulfilled');
    const stale = outcomes.filter(
      (outcome) =>
        outcome.status === 'rejected' &&
        outcome.reason instanceof StaleBeneficiaryStatusError,
    );
    expect(succeeded).toHaveLength(1);
    expect(stale).toHaveLength(1);
    for (const sortBy of [
      'institution',
      'program',
      'semester',
      'cohortYear',
    ] as const) {
      const inactive = await dao.findAll(
        {
          inactiveOnly: 'true',
          sortBy,
          direction: 'desc',
          search: '5100000005',
        },
        { page: 1, limit: 1 },
      );
      expect(inactive.total).toBe(1);
      expect(inactive.data[0].id).toBe(created.id);
    }

    const tenant = await tenants.forIes(IES_A);
    const history = await tenant.beneficiaryStatusHistory.findMany({
      where: { beneficiaryId: created.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(history.map(({ newStatus }) => newStatus)).toEqual([
      BeneficiaryStatus.ACTIVE,
      BeneficiaryStatus.SUSPENDED,
    ]);
  });

  it('lists both schemas through the consolidated view', async () => {
    await dao.create(newBeneficiary('5100000006', IES_A, PROGRAM_A));
    await dao.create(newBeneficiary('5100000007', IES_B, PROGRAM_B));

    const all = await dao.findAll({}, { page: 1, limit: 100 });
    expect(all.total).toBeGreaterThanOrEqual(2);
    expect(all.data.map(({ iesId }) => iesId)).toEqual(
      expect.arrayContaining([IES_A, IES_B]),
    );

    const onlyB = await dao.findAll({ iesId: IES_B }, { page: 1, limit: 100 });
    expect(onlyB.data.length).toBeGreaterThan(0);
    expect(onlyB.data.every(({ iesId }) => iesId === IES_B)).toBe(true);

    const ids = all.data.map(({ id }) => id);
    expect(ids).toEqual([...ids].sort());
  });

  it('treats LIKE wildcards in the search as literal characters', async () => {
    const beneficiary = newBeneficiary('5100000008', IES_A, PROGRAM_A);
    beneficiary.fullName = 'Test%_Beneficiary';
    await dao.create(beneficiary);

    const percent = await dao.findAll({ search: '%' }, { page: 1, limit: 100 });
    const underscore = await dao.findAll(
      { search: '_' },
      { page: 1, limit: 100 },
    );
    expect(percent.total).toBe(1);
    expect(percent.data[0]?.documentNumber).toBe('5100000008');
    expect(underscore.total).toBe(1);
    expect(underscore.data[0]?.documentNumber).toBe('5100000008');
  });

  describe('through the service', () => {
    const admin = { ...adminUser, id: CHANGED_BY };
    const registration = (documentNumber: string) =>
      registrationData(documentNumber, IES_A, PROGRAM_A);

    function buildService(): BeneficiariesService {
      const programs = new FakeProgramDirectory();
      programs.programs.set(PROGRAM_A, reference(PROGRAM_A, IES_A));
      return new BeneficiariesService(
        dao,
        transactions,
        app.get(AuditLogger),
        app.get(ScopeService),
        { exists: () => Promise.resolve(true) },
        programs,
        studentAccounts,
        {
          send: async (account) => {
            invitations.push(account);
            const { rows } = await db.query<{ found: boolean }>(
              'SELECT EXISTS (SELECT 1 FROM public."user" WHERE id = $1) AS found',
              [account.id],
            );
            expect(rows[0]?.found).toBe(true);
          },
        } satisfies AccountInvitation,
      );
    }

    const auditRows = async (studentId: string) => {
      const { rows } = await db.query<{ action: string; user_role: string }>(
        'SELECT action, user_role FROM public.audit_logs WHERE student_id = $1 ORDER BY created_at',
        [studentId],
      );
      return rows;
    };

    it('audits each change in the history of the student', async () => {
      const service = buildService();
      const created = await service.create(registration('5200000001'), admin);
      await service.updateStatus(
        created.id,
        {
          status: BeneficiaryStatus.DEFERRED,
          reason: 'Medical leave',
          effectiveDate: '2026-03-01',
        },
        admin,
      );

      await expect(auditRows(created.id)).resolves.toEqual([
        { action: 'CREATE', user_role: 'ADMIN' },
        { action: 'STATUS_CHANGE', user_role: 'ADMIN' },
      ]);
    });

    it('creates a scoped student account, invites after commit, and updates its email', async () => {
      const service = buildService();
      const data = registration('5200000010');
      data.email = '5200000010@example.com';
      const beneficiary = await service.create(data, admin);
      const account = await db.query<{
        role: string;
        iesId: string;
        studentId: string;
        emailVerified: boolean;
      }>(
        'SELECT role, "iesId", "studentId", "emailVerified" FROM public."user" WHERE "studentId" = $1',
        [beneficiary.id],
      );
      expect(account.rows[0]).toEqual({
        role: 'STUDENT',
        iesId: IES_A,
        studentId: beneficiary.id,
        emailVerified: false,
      });
      expect(invitations.at(-1)).toMatchObject({
        email: beneficiary.email.toLowerCase(),
      });

      await service.update(
        beneficiary.id,
        { email: 'updated-student@example.com' },
        admin,
      );
      await expect(
        db.query(
          'SELECT 1 FROM public."user" WHERE "studentId" = $1 AND email = $2',
          [beneficiary.id, 'updated-student@example.com'],
        ),
      ).resolves.toMatchObject({ rowCount: 1 });
    });

    it('rejects an email already in use without storing the beneficiary', async () => {
      const service = buildService();
      await service.create(registration('5200000011'), admin);
      const duplicate = registration('5200000012');
      duplicate.email = '5200000011@example.com';
      await expect(service.create(duplicate, admin)).rejects.toThrow(
        'already registered',
      );
      await expect(dao.isDocumentNumberRegistered('5200000012')).resolves.toBe(
        false,
      );
    });

    it('reports an email taken by a concurrent registration', async () => {
      await buildService().create(registration('5200000013'), admin);

      // Straight to the DAO: the unique index decides, not the prior check.
      await expect(
        transactions.run(IES_A, async (tx) => {
          const row = await dao.create(
            newBeneficiary('5200000014', IES_A, PROGRAM_A),
            tx,
          );
          return studentAccounts.create(
            {
              beneficiaryId: row.id,
              email: '5200000013@EXAMPLE.com',
              name: row.fullName,
              iesId: IES_A,
            },
            tx,
          );
        }),
      ).rejects.toBeInstanceOf(StudentEmailUniqueViolationError);
      await expect(dao.isDocumentNumberRegistered('5200000014')).resolves.toBe(
        false,
      );
    });

    it('registers nothing when the audit entry cannot be written', async () => {
      await db.query(
        `ALTER TABLE public.audit_logs ADD CONSTRAINT test_reject CHECK (entity <> 'beneficiary') NOT VALID`,
      );
      try {
        await expect(
          buildService().create(registration('5200000002'), admin),
        ).rejects.toThrow();
      } finally {
        await db.query(
          'ALTER TABLE public.audit_logs DROP CONSTRAINT test_reject',
        );
      }

      await expect(dao.isDocumentNumberRegistered('5200000002')).resolves.toBe(
        false,
      );
      await expect(
        db.query('SELECT 1 FROM public."user" WHERE email = $1', [
          '5200000002@example.com',
        ]),
      ).resolves.toMatchObject({ rowCount: 0 });
    });
  });
});
