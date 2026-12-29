import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import type { INestApplicationContext } from '@nestjs/common';
import { AuthorizationModule } from '@nestjs/authorization';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import {
  GenericContainer,
  type StartedTestContainer,
  Wait,
} from 'testcontainers';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  BeneficiaryStatus,
  BeneficiaryStatusCause,
} from '../../../src/common/enums/index.js';
import { AccessPolicy } from '../../../src/common/guards/access.policy.js';
import { AuditLogger } from '../../../src/common/ports/audit-logger.js';
import { TenantTransactionRunner } from '../../../src/common/ports/tenant-transaction-runner.js';
import { PrismaModule } from '../../../src/database/prisma.module.js';
import { PrismaService } from '../../../src/database/prisma.service.js';
import { TenantPrismaService } from '../../../src/database/tenant-prisma.service.js';
import {
  DuplicateDocumentNumberError,
  StaleBeneficiaryStatusError,
} from '../../../src/modules/beneficiaries/dao/beneficiary.dao.js';
import {
  buildBeneficiaryOperations,
  type BeneficiaryOperations,
} from '../../helpers/beneficiary-operations.js';
import {
  DuplicateDocumentNumberException,
  EmailInUseException,
  IesNotReadyException,
  InactiveProgramException,
} from '../../../src/modules/beneficiaries/beneficiary.errors.js';
import { PrismaBeneficiaryDao } from '../../../src/modules/beneficiaries/dao/prisma-beneficiary.dao.js';
import { StudentEmailUniqueViolationError } from '../../../src/modules/beneficiaries/dao/student-account.dao.js';
import { PrismaStudentAccountDao } from '../../../src/modules/beneficiaries/dao/prisma-student-account.dao.js';
import type { AccountInvitation } from '../../../src/modules/users/account-invitation.js';
import { PasswordLinkInvitation } from '../../../src/modules/users/password-link-invitation.js';
import type { MailService } from '../../../src/modules/mail/mail.service.js';
import { ConfigModule, ConfigService } from '@nestjs/config';
import type { ProgramReference } from '../../../src/modules/beneficiaries/program-directory.js';
import { createBetterAuth } from '../../../src/modules/auth/config/better-auth.config.js';
import { ScopeService } from '../../../src/modules/auth/index.js';
import {
  FakeProgramDirectory,
  reference,
} from '../../fakes/beneficiary-fakes.js';
import { adminUser } from '../../helpers/users.js';

const ROOT = resolve(import.meta.dirname, '../../..');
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
  statusCause: null,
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

  it('rejects a document already registered in the same IES', async () => {
    await dao.create(newBeneficiary('5100000009', IES_A, PROGRAM_A));

    await expect(
      dao.create(newBeneficiary('5100000009', IES_A, PROGRAM_A)),
    ).rejects.toThrow(DuplicateDocumentNumberError);
  });

  it('reports an IES without a schema as not ready, and one with it as ready', async () => {
    await db.query(
      `INSERT INTO public.ies (id, name, tax_id, schema_name, updated_at)
       VALUES ('ies-beneficiaries-pending', 'Pending', '910000003-3', 'ies_test_pending', now())`,
    );

    await expect(dao.isIesReady('ies-beneficiaries-pending')).resolves.toBe(
      false,
    );
    await expect(dao.isIesReady(IES_A)).resolves.toBe(true);
    const { rows } = await db.query<{ found: boolean }>(
      `SELECT EXISTS (SELECT 1 FROM information_schema.schemata
                      WHERE schema_name = 'ies_test_pending') AS found`,
    );
    expect(rows[0]?.found).toBe(false);
  });

  it('writes one history row when two status changes race', async () => {
    const created = await dao.create(
      newBeneficiary('5100000005', IES_A, PROGRAM_A),
    );
    const change = {
      previousStatus: BeneficiaryStatus.ACTIVE,
      previousCause: null,
      newStatus: BeneficiaryStatus.SUSPENDED,
      newCause: BeneficiaryStatusCause.SUSPENSION,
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
    expect(history.map(({ cause }) => cause)).toEqual([
      null,
      BeneficiaryStatusCause.SUSPENSION,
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

  it('applies every list filter; one status covers each of its causes', async () => {
    const program = 'program-beneficiaries-filters';
    await db.query(
      `INSERT INTO public.programs
         (id, ies_id, name, duration_semesters, schedule, updated_at)
       VALUES ($1, $2, 'Program Filters', 10, 'DAY', now())`,
      [program, IES_B],
    );
    const statuses = [
      [BeneficiaryStatus.WITHDRAWN, BeneficiaryStatusCause.WITHDRAWAL],
      [BeneficiaryStatus.WITHDRAWN, BeneficiaryStatusCause.BENEFIT_LOSS],
      [BeneficiaryStatus.GRADUATED, BeneficiaryStatusCause.GRADUATION],
      [BeneficiaryStatus.GRADUATED, BeneficiaryStatusCause.CONDONATION],
      [BeneficiaryStatus.SUSPENDED, BeneficiaryStatusCause.SUSPENSION],
    ] as const;
    const ids: string[] = [];
    for (const [index, [status, statusCause]] of statuses.entries()) {
      const created = await dao.create({
        ...newBeneficiary(`54000000${index}`, IES_B, program),
        fullName: 'Same Name',
        sex: index % 2 === 0 ? 'FEMALE' : 'MALE',
        cohortYear: 2024,
        status,
        statusCause,
      });
      ids.push(created.id);
    }
    const listed = async (filter: Parameters<typeof dao.findAll>[0]) =>
      (
        await dao.findAll(
          { programId: program, ...filter },
          { page: 1, limit: 100 },
        )
      ).data.map(({ status }) => status);
    const causesOf = async (status: BeneficiaryStatus) =>
      (
        await dao.findAll(
          { programId: program, status },
          { page: 1, limit: 100 },
        )
      ).data
        .map(({ statusCause }) => String(statusCause))
        .sort((a, b) => a.localeCompare(b));

    await expect(causesOf(BeneficiaryStatus.WITHDRAWN)).resolves.toEqual([
      BeneficiaryStatusCause.BENEFIT_LOSS,
      BeneficiaryStatusCause.WITHDRAWAL,
    ]);
    await expect(causesOf(BeneficiaryStatus.GRADUATED)).resolves.toEqual([
      BeneficiaryStatusCause.CONDONATION,
      BeneficiaryStatusCause.GRADUATION,
    ]);
    expect(await listed({ status: BeneficiaryStatus.SUSPENDED })).toEqual([
      BeneficiaryStatus.SUSPENDED,
    ]);
    expect(await listed({ sex: 'FEMALE' })).toHaveLength(3);
    expect(await listed({ sex: 'MALE' })).toHaveLength(2);
    expect(await listed({ cohortYear: 2024, iesId: IES_B })).toHaveLength(5);
    expect(await listed({ cohortYear: 2023 })).toEqual([]);
    expect(await listed({ iesId: IES_A })).toEqual([]);

    // Equal names: the id breaks the tie, so pages never repeat or skip a row.
    const pages = [];
    for (const page of [1, 2, 3]) {
      const { data, total } = await dao.findAll(
        { programId: program },
        { page, limit: 2 },
      );
      expect(total).toBe(5);
      pages.push(...data.map(({ id }) => id));
    }
    expect(pages).toEqual([...ids].sort());
  });

  describe('through the service', () => {
    const admin = { ...adminUser, id: CHANGED_BY };
    const registration = (documentNumber: string) =>
      registrationData(documentNumber, IES_A, PROGRAM_A);

    function buildService(
      extraPrograms: ProgramReference[] = [],
      invitation?: AccountInvitation,
    ): BeneficiaryOperations {
      const programs = new FakeProgramDirectory();
      programs.programs.set(PROGRAM_A, reference(PROGRAM_A, IES_A));
      programs.programs.set(PROGRAM_B, reference(PROGRAM_B, IES_B));
      for (const program of extraPrograms)
        programs.programs.set(program.id, program);
      return buildBeneficiaryOperations({
        dao,
        transactions,
        audit: app.get(AuditLogger),
        scope: app.get(ScopeService),
        iesDirectory: { exists: () => Promise.resolve(true) },
        programs,
        studentAccounts,
        invitation:
          invitation ??
          ({
            send: async (account) => {
              invitations.push(account);
              const { rows } = await db.query<{ found: boolean }>(
                'SELECT EXISTS (SELECT 1 FROM public."user" WHERE id = $1) AS found',
                [account.id],
              );
              expect(rows[0]?.found).toBe(true);
              return true;
            },
          } satisfies AccountInvitation),
      });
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
          status: BeneficiaryStatus.SUSPENDED,
          cause: BeneficiaryStatusCause.DEFERRAL,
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
      await vi.waitFor(() =>
        expect(invitations.at(-1)).toMatchObject({
          email: beneficiary.email.toLowerCase(),
        }),
      );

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

    describe('an email change', () => {
      const newPassword = 'Chosen#Password2027';
      // The real better-auth, on the test database: it decides whether a
      // link still works, as POST /auth/reset-password would.
      const auth = () =>
        createBetterAuth(
          {
            baseURL: 'http://localhost:3000',
            secret: randomBytes(32).toString('hex'),
            databaseUrl,
            trustedOrigins: [],
            jwtIssuer: 'http://localhost:3000',
            jwtAudience: 'http://localhost:3000',
          },
          db,
        );
      /** Issues a link the way the invitation (HU-21) and the recovery do. */
      const issueLink = async (userId: string): Promise<string> => {
        const token = randomBytes(12).toString('hex');
        await db.query(
          `INSERT INTO public.verification (id, identifier, value, "expiresAt")
           VALUES ($1, $2, $3, now() + interval '1 day')`,
          [randomBytes(8).toString('hex'), `reset-password:${token}`, userId],
        );
        return token;
      };
      const openSession = (userId: string) =>
        db.query(
          `INSERT INTO public.session (id, token, "userId", "expiresAt", "updatedAt")
           VALUES ($1, $1, $2, now() + interval '1 day', now())`,
          [randomBytes(8).toString('hex'), userId],
        );
      const accessOf = async (userId: string) => {
        const { rows } = await db.query<{
          email_verified: boolean;
          links: number;
          sessions: number;
        }>(
          `SELECT u."emailVerified" AS email_verified,
             (SELECT count(*)::int FROM public.verification WHERE value = u.id) AS links,
             (SELECT count(*)::int FROM public.session WHERE "userId" = u.id) AS sessions
           FROM public."user" u WHERE u.id = $1`,
          [userId],
        );
        return rows[0];
      };
      const registerStudent = async (documentNumber: string) => {
        const beneficiary = await buildService().create(
          registration(documentNumber),
          admin,
        );
        const { rows } = await db.query<{ id: string }>(
          'SELECT id FROM public."user" WHERE "studentId" = $1',
          [beneficiary.id],
        );
        const userId = rows[0]?.id ?? '';
        await db.query(
          'UPDATE public."user" SET "emailVerified" = true WHERE id = $1',
          [userId],
        );
        return { beneficiary, userId };
      };

      it('makes a link issued to the old email unusable and invites the new one', async () => {
        const { beneficiary, userId } = await registerStudent('5300000041');
        const oldLink = await issueLink(userId);
        const otherUserLink = await issueLink(CHANGED_BY);
        await openSession(userId);
        const invited = invitations.length;

        await buildService().update(
          beneficiary.id,
          { email: 'moved-5300000041@example.com' },
          admin,
        );

        await expect(accessOf(userId)).resolves.toEqual({
          email_verified: false,
          links: 0,
          sessions: 0,
        });
        await expect(
          auth().api.resetPassword({ body: { token: oldLink, newPassword } }),
        ).rejects.toThrow();
        expect(invitations.slice(invited)).toEqual([
          expect.objectContaining({
            id: userId,
            email: 'moved-5300000041@example.com',
          }),
        ]);
        // Another account keeps its own link, and a link issued for the
        // current email works.
        await expect(
          db.query('SELECT 1 FROM public.verification WHERE identifier = $1', [
            `reset-password:${otherUserLink}`,
          ]),
        ).resolves.toMatchObject({ rowCount: 1 });
        await expect(
          auth().api.resetPassword({
            body: { token: await issueLink(userId), newPassword },
          }),
        ).resolves.toEqual({ status: true });
      });

      describe('racing the asynchronous invitation', () => {
        type Mail = { email: string; token: string };
        /**
         * The real invitation of HU-21 (better-auth token, configured link),
         * with a mailbox instead of SMTP. `hold` keeps the first email waiting.
         */
        const realInvitation = (hold?: Promise<void>) => {
          const sent: Mail[] = [];
          let held = hold;
          const mail = {
            sendAccountInvitationEmail: async (
              email: string,
              _name: string,
              url: string,
            ) => {
              const waiting = held;
              held = undefined;
              await waiting;
              sent.push({
                email,
                token: new URL(url).searchParams.get('token') ?? '',
              });
            },
          };
          const invitation = new PasswordLinkInvitation(
            auth(),
            new ConfigService({ FRONTEND_URL: 'http://localhost:5173' }),
            mail as unknown as MailService,
          );
          return { invitation, sent };
        };
        const gate = () => {
          let open = () => {};
          const opened = new Promise<void>((resolve) => {
            open = resolve;
          });
          return { open, opened };
        };
        const resets = (token: string) =>
          auth()
            .api.resetPassword({ body: { token, newPassword } })
            .then(
              () => 'accepted',
              () => 'rejected',
            );
        const registration61 = (documentNumber: string) => {
          const data = registration(documentNumber);
          data.email = `old-${documentNumber}@example.com`;
          return data;
        };

        it('drops the invitation of an address changed before it is sent', async () => {
          const { invitation, sent } = realInvitation();
          const start = gate();
          const finished = gate();
          const lockedAccount =
            studentAccounts.withLockedAccount.bind(studentAccounts);
          const spy = vi
            .spyOn(studentAccounts, 'withLockedAccount')
            .mockImplementationOnce(async (userId, work) => {
              await start.opened;
              await lockedAccount(userId, work);
              finished.open();
            });
          try {
            const service = buildService([], invitation);
            const created = await service.create(
              registration61('5300000061'),
              admin,
            );
            // The change commits while the registration invitation waits.
            await service.update(
              created.id,
              { email: 'new-5300000061@example.com' },
              admin,
            );
            await vi.waitFor(() => expect(sent).toHaveLength(1));
            start.open();
            await finished.opened;
          } finally {
            spy.mockRestore();
          }

          expect(sent.map(({ email }) => email)).toEqual([
            'new-5300000061@example.com',
          ]);
          await expect(resets(sent[0]?.token ?? '')).resolves.toBe('accepted');
        });

        it('makes a change wait for an invitation in progress and then revokes its link', async () => {
          const mailbox = gate();
          const { invitation, sent } = realInvitation(mailbox.opened);
          const service = buildService([], invitation);
          const created = await service.create(
            registration61('5300000062'),
            admin,
          );
          // The invitation holds the account lock while its email waits.
          await vi.waitFor(async () => {
            const { rows } = await db.query<{ links: number }>(
              `SELECT count(*)::int AS links FROM public.verification v
                 JOIN public."user" u ON u.id = v.value
                WHERE u."studentId" = $1`,
              [created.id],
            );
            expect(rows[0]?.links).toBe(1);
          });

          const changing = service.update(
            created.id,
            { email: 'new-5300000062@example.com' },
            admin,
          );
          await vi.waitFor(
            async () => {
              const { rows } = await db.query<{ waiting: number }>(
                `SELECT count(*)::int AS waiting FROM pg_stat_activity
                  WHERE wait_event_type = 'Lock' AND query LIKE '%WITH previous AS%'`,
              );
              expect(rows[0]?.waiting).toBe(1);
            },
            { timeout: 10_000 },
          );
          mailbox.open();
          await changing;
          await vi.waitFor(() => expect(sent).toHaveLength(2));

          expect(sent.map(({ email }) => email)).toEqual([
            'old-5300000062@example.com',
            'new-5300000062@example.com',
          ]);
          await expect(resets(sent[0]?.token ?? '')).resolves.toBe('rejected');
          await expect(resets(sent[1]?.token ?? '')).resolves.toBe('accepted');
        });
      });

      it('keeps links and sessions when only the name or the letter case changes', async () => {
        const { beneficiary, userId } = await registerStudent('5300000042');
        await issueLink(userId);
        await openSession(userId);

        await buildService().update(
          beneficiary.id,
          {
            fullName: 'Renamed Student',
            email: beneficiary.email.toUpperCase(),
          },
          admin,
        );

        await expect(accessOf(userId)).resolves.toEqual({
          email_verified: true,
          links: 1,
          sessions: 1,
        });

        // An account stored with capitals by another flow, renamed only.
        await db.query(
          'UPDATE public."user" SET email = upper(email) WHERE id = $1',
          [userId],
        );
        await buildService().update(
          beneficiary.id,
          { fullName: 'Renamed Again' },
          admin,
        );
        await expect(accessOf(userId)).resolves.toEqual({
          email_verified: true,
          links: 1,
          sessions: 1,
        });
      });

      it('does not invite a student who already has a password', async () => {
        const { beneficiary, userId } = await registerStudent('5300000043');
        await db.query(
          `INSERT INTO public.account (id, "accountId", "providerId", "userId", password, "updatedAt")
           VALUES ($1, $1, 'credential', $1, 'stored-hash', now())`,
          [userId],
        );
        const invited = invitations.length;

        await buildService().update(
          beneficiary.id,
          { email: 'moved-5300000043@example.com' },
          admin,
        );

        expect(invitations.length).toBe(invited);
        await expect(accessOf(userId)).resolves.toMatchObject({ links: 0 });
      });

      it('keeps the old links when the edit is undone', async () => {
        const { beneficiary, userId } = await registerStudent('5300000044');
        await issueLink(userId);
        await openSession(userId);
        const invited = invitations.length;
        await db.query(
          `CREATE FUNCTION public.test_reject_email_audit() RETURNS trigger AS $$
           BEGIN RAISE EXCEPTION 'audit unavailable'; END $$ LANGUAGE plpgsql`,
        );
        await db.query(
          `CREATE TRIGGER test_reject_email_audit BEFORE INSERT ON public.audit_logs
           FOR EACH ROW WHEN (NEW.student_id = '${beneficiary.id}')
           EXECUTE FUNCTION public.test_reject_email_audit()`,
        );
        try {
          await expect(
            buildService().update(
              beneficiary.id,
              { email: 'moved-5300000044@example.com' },
              admin,
            ),
          ).rejects.toThrow();
        } finally {
          await db.query(
            'DROP TRIGGER test_reject_email_audit ON public.audit_logs',
          );
          await db.query('DROP FUNCTION public.test_reject_email_audit()');
        }

        await expect(accessOf(userId)).resolves.toEqual({
          email_verified: true,
          links: 1,
          sessions: 1,
        });
        expect(invitations.length).toBe(invited);
      });
    });

    describe('a program deactivated during the registration', () => {
      const RACE_PROGRAM = 'program-beneficiaries-race';
      // The directory read before the transaction still says active.
      const staleService = () => buildService([reference(RACE_PROGRAM, IES_A)]);
      const raceRegistration = (documentNumber: string) =>
        registrationData(documentNumber, IES_A, RACE_PROGRAM);
      const written = async (documentNumber: string) => {
        const { rows } = await db.query<{ stored: number; indexed: number }>(
          `SELECT
             (SELECT count(*)::int FROM ${SCHEMA_A}.beneficiaries WHERE document_number = $1) AS stored,
             (SELECT count(*)::int FROM public.beneficiary_index WHERE document_number = $1) AS indexed`,
          [documentNumber],
        );
        return rows[0];
      };
      const setActive = (active: boolean) =>
        db.query('UPDATE public.programs SET active = $2 WHERE id = $1', [
          RACE_PROGRAM,
          active,
        ]);

      beforeAll(async () => {
        await db.query(
          `INSERT INTO public.programs
             (id, ies_id, name, duration_semesters, schedule, updated_at)
           VALUES ($1, $2, 'Program race', 10, 'DAY', now())`,
          [RACE_PROGRAM, IES_A],
        );
      });

      it('answers 409 and writes nothing when the program is already inactive', async () => {
        await setActive(false);
        try {
          await expect(
            staleService().create(raceRegistration('5300000051'), admin),
          ).rejects.toThrow(InactiveProgramException);
        } finally {
          await setActive(true);
        }
        await expect(written('5300000051')).resolves.toEqual({
          stored: 0,
          indexed: 0,
        });
      });

      it('waits for a deactivation in progress and then refuses the registration', async () => {
        const deactivation = await db.connect();
        try {
          await deactivation.query('BEGIN');
          await deactivation.query(
            'UPDATE public.programs SET active = false WHERE id = $1',
            [RACE_PROGRAM],
          );
          const registering = staleService()
            .create(raceRegistration('5300000052'), admin)
            .then(
              () => 'registered',
              (error: unknown) => error,
            );
          // The registration waits on the row lock of the deactivation.
          await vi.waitFor(
            async () => {
              const { rows } = await db.query<{ waiting: number }>(
                `SELECT count(*)::int AS waiting FROM pg_stat_activity
                  WHERE wait_event_type = 'Lock' AND query LIKE '%FOR SHARE%'`,
              );
              expect(rows[0]?.waiting).toBe(1);
            },
            { timeout: 10_000 },
          );
          await deactivation.query('COMMIT');

          await expect(registering).resolves.toBeInstanceOf(
            InactiveProgramException,
          );
        } finally {
          await deactivation.query('ROLLBACK').catch(() => undefined);
          deactivation.release();
          await setActive(true);
        }
        await expect(written('5300000052')).resolves.toEqual({
          stored: 0,
          indexed: 0,
        });
      });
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

    /** What the database holds for a document: rows that must never be orphans. */
    const storedFor = async (documentNumber: string) => {
      const { rows } = await db.query<{
        indexed: number;
        accounts: number;
        audits: number;
      }>(
        `SELECT
           (SELECT count(*)::int FROM public.beneficiary_index WHERE document_number = $1) AS indexed,
           (SELECT count(*)::int FROM public."user" u
              JOIN public.beneficiary_index i ON i.beneficiary_id = u."studentId"
             WHERE i.document_number = $1) AS accounts,
           (SELECT count(*)::int FROM public.audit_logs a
              JOIN public.beneficiary_index i ON i.beneficiary_id = a.student_id
             WHERE i.document_number = $1 AND a.action = 'CREATE') AS audits`,
        [documentNumber],
      );
      return rows[0];
    };

    const rejectionsOf = (outcomes: PromiseSettledResult<unknown>[]) =>
      outcomes.flatMap((outcome) =>
        outcome.status === 'rejected' ? [outcome.reason] : [],
      );

    it.each([
      ['the same IES', IES_B],
      ['different IES', IES_A],
    ])(
      'registers once when two registrations of one document race in %s',
      async (_case, otherIes) => {
        const documentNumber = otherIes === IES_A ? '5300000002' : '5300000001';
        const first = registrationData(documentNumber, IES_B, PROGRAM_B);
        const second = {
          ...registrationData(
            documentNumber,
            otherIes,
            otherIes === IES_A ? PROGRAM_A : PROGRAM_B,
          ),
          email: `other-${documentNumber}@example.com`,
        };

        const outcomes = await Promise.allSettled([
          buildService().create(first, admin),
          buildService().create(second, admin),
        ]);

        const rejections = rejectionsOf(outcomes);
        expect(rejections).toHaveLength(1);
        expect(rejections[0]).toBeInstanceOf(DuplicateDocumentNumberException);
        await expect(storedFor(documentNumber)).resolves.toEqual({
          indexed: 1,
          accounts: 1,
          audits: 1,
        });
      },
    );

    it.each([
      [
        'the same spelling',
        'race-shared@example.com',
        'race-shared@example.com',
      ],
      ['a different case', 'Race-Mixed@Example.com', 'race-mixed@EXAMPLE.COM'],
    ])(
      'gives an email to one of two racing registrations with %s',
      async (_case, firstEmail, secondEmail) => {
        const [firstDoc, secondDoc] =
          firstEmail === secondEmail
            ? ['5300000011', '5300000012']
            : ['5300000013', '5300000014'];

        const outcomes = await Promise.allSettled([
          buildService().create(
            { ...registration(firstDoc), email: firstEmail },
            admin,
          ),
          buildService().create(
            { ...registration(secondDoc), email: secondEmail },
            admin,
          ),
        ]);

        const rejections = rejectionsOf(outcomes);
        expect(rejections).toHaveLength(1);
        expect(rejections[0]).toBeInstanceOf(EmailInUseException);
        const stored = [await storedFor(firstDoc), await storedFor(secondDoc)];
        expect(stored).toEqual(
          expect.arrayContaining([
            { indexed: 1, accounts: 1, audits: 1 },
            { indexed: 0, accounts: 0, audits: 0 },
          ]),
        );
        const { rows } = await db.query<{ n: number }>(
          'SELECT count(*)::int AS n FROM public."user" WHERE lower(email) = lower($1)',
          [firstEmail],
        );
        expect(rows[0]?.n).toBe(1);
      },
    );

    it('answers 409 for an IES whose schema does not exist yet, writing nothing', async () => {
      await db.query(
        `INSERT INTO public.ies (id, name, tax_id, schema_name, updated_at)
         VALUES ('ies-beneficiaries-unready', 'Unready', '910000004-4', 'ies_test_unready', now())`,
      );
      const programs = new FakeProgramDirectory();
      programs.programs.set(
        'program-unready',
        reference('program-unready', 'ies-beneficiaries-unready'),
      );
      const service = buildBeneficiaryOperations({
        dao,
        transactions,
        audit: app.get(AuditLogger),
        scope: app.get(ScopeService),
        iesDirectory: { exists: () => Promise.resolve(true) },
        programs,
        studentAccounts,
        invitation: { send: () => Promise.resolve(true) },
      });
      const data = registrationData(
        '5300000021',
        'ies-beneficiaries-unready',
        'program-unready',
      );

      await expect(service.validateRegistration(data, admin)).rejects.toThrow(
        IesNotReadyException,
      );
      await expect(service.create(data, admin)).rejects.toThrow(
        IesNotReadyException,
      );
      await expect(storedFor('5300000021')).resolves.toEqual({
        indexed: 0,
        accounts: 0,
        audits: 0,
      });
    });

    describe('concurrent edits', () => {
      type AuditedChange = {
        old_value: Record<string, string>;
        new_value: Record<string, string>;
      };
      const updates = async (id: string) => {
        const { rows } = await db.query<AuditedChange>(
          `SELECT old_value, new_value FROM public.audit_logs
            WHERE student_id = $1 AND action = 'UPDATE' ORDER BY created_at`,
          [id],
        );
        return rows;
      };
      /**
       * Puts the audited edits in the order they were applied. created_at is
       * the start of each transaction, and an edit that waited for the lock
       * may have started first, so the order comes from the values instead.
       */
      const chainOf = (
        audited: AuditedChange[],
        field: string,
        start: string,
      ): AuditedChange[] => {
        const next = audited.find(
          ({ old_value }) => old_value[field] === start,
        );
        if (!next) return [];
        const rest = audited.filter((entry) => entry !== next);
        return [next, ...chainOf(rest, field, next.new_value[field] ?? '')];
      };
      const stored = async (id: string) => {
        const { rows } = await db.query<{
          full_name: string;
          email: string;
          phone: string;
          origin_school: string;
          account_email: string;
          account_name: string;
        }>(
          `SELECT b.full_name, b.email, b.phone, b.origin_school,
                  u.email AS account_email, u.name AS account_name
             FROM ${SCHEMA_A}.beneficiaries b
             JOIN public."user" u ON u."studentId" = b.id
            WHERE b.id = $1`,
          [id],
        );
        return rows[0];
      };

      it('keeps both changes and their audit when two edits touch different fields', async () => {
        const created = await buildService().create(
          registration('5300000031'),
          admin,
        );

        await Promise.all([
          buildService().update(created.id, { phone: '3110000031' }, admin),
          buildService().update(
            created.id,
            { originSchool: 'Racing School' },
            admin,
          ),
        ]);

        await expect(stored(created.id)).resolves.toMatchObject({
          phone: '3110000031',
          origin_school: 'Racing School',
        });
        const audited = await updates(created.id);
        expect(audited).toHaveLength(2);
        expect(audited).toEqual(
          expect.arrayContaining([
            {
              old_value: { phone: '3000000000' },
              new_value: { phone: '3110000031' },
            },
            {
              old_value: { originSchool: 'Test School' },
              new_value: { originSchool: 'Racing School' },
            },
          ]),
        );
      });

      it('audits a chain of old and new values when two edits touch the same field', async () => {
        const created = await buildService().create(
          registration('5300000032'),
          admin,
        );

        await Promise.all([
          buildService().update(created.id, { phone: '3110000001' }, admin),
          buildService().update(created.id, { phone: '3110000002' }, admin),
        ]);

        // Each edit saw the value the previous one left, never a stale copy:
        // the two entries link from the registered value to the stored one.
        const chain = chainOf(await updates(created.id), 'phone', '3000000000');
        expect(chain).toHaveLength(2);
        await expect(stored(created.id)).resolves.toMatchObject({
          phone: chain[1]?.new_value.phone,
        });
      });

      it('leaves the beneficiary and its account with the same email after two racing email edits', async () => {
        const created = await buildService().create(
          registration('5300000033'),
          admin,
        );

        await Promise.all([
          buildService().update(
            created.id,
            { email: 'race-one@example.com', fullName: 'Name One' },
            admin,
          ),
          buildService().update(
            created.id,
            { email: 'race-two@example.com', fullName: 'Name Two' },
            admin,
          ),
        ]);

        const row = await stored(created.id);
        expect(row?.account_email).toBe(row?.email.toLowerCase());
        expect(row?.account_name).toBe(row?.full_name);
        const chain = chainOf(
          await updates(created.id),
          'email',
          '5300000033@example.com',
        );
        expect(chain).toHaveLength(2);
        expect(chain[1]?.new_value.email).toBe(row?.email);
      });

      it('undoes the edit when the account email is taken', async () => {
        await buildService().create(registration('5300000034'), admin);
        const created = await buildService().create(
          registration('5300000035'),
          admin,
        );

        // Straight to the transaction: the unique index decides, not the check.
        await expect(
          transactions.run(IES_A, async (tx) => {
            await dao.update(created.id, { phone: '3110000035' }, tx);
            await studentAccounts.update(
              { beneficiaryId: created.id, email: '5300000034@EXAMPLE.com' },
              tx,
            );
          }),
        ).rejects.toBeInstanceOf(StudentEmailUniqueViolationError);
        await expect(stored(created.id)).resolves.toMatchObject({
          phone: '3000000000',
          account_email: '5300000035@example.com',
        });
      });

      it('undoes the edit and the account change when the audit entry fails', async () => {
        const created = await buildService().create(
          registration('5300000036'),
          admin,
        );
        await db.query(
          `ALTER TABLE public.audit_logs ADD CONSTRAINT test_reject_update CHECK (action <> 'UPDATE') NOT VALID`,
        );
        try {
          await expect(
            buildService().update(
              created.id,
              { email: 'never-saved@example.com', phone: '3110000036' },
              admin,
            ),
          ).rejects.toThrow();
        } finally {
          await db.query(
            'ALTER TABLE public.audit_logs DROP CONSTRAINT test_reject_update',
          );
        }

        await expect(stored(created.id)).resolves.toMatchObject({
          email: '5300000036@example.com',
          phone: '3000000000',
          account_email: '5300000036@example.com',
        });
      });
    });
  });
});
