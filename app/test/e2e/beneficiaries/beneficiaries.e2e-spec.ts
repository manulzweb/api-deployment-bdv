import { ProgramsService } from '../../../src/modules/programs/programs.service.js';
import { request as httpRequest } from 'node:http';
import { Module } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Role } from '../../../src/common/enums/index.js';
import { AuditLogger } from '../../../src/common/ports/audit-logger.js';
import { TenantTransactionRunner } from '../../../src/common/ports/tenant-transaction-runner.js';
import { BeneficiariesModule } from '../../../src/modules/beneficiaries/beneficiaries.module.js';
import { BeneficiariesController } from '../../../src/modules/beneficiaries/beneficiaries.controller.js';
import { BENEFICIARY_SERVICES } from '../../../src/modules/beneficiaries/beneficiary-services.js';
import { BeneficiaryImportController } from '../../../src/modules/beneficiaries/beneficiary-import.controller.js';
import { BeneficiaryImportService } from '../../../src/modules/beneficiaries/beneficiary-import.service.js';
import { BeneficiaryDao } from '../../../src/modules/beneficiaries/dao/beneficiary.dao.js';
import {
  forbiddenErrorSchema,
  httpErrorSchema,
  unauthorizedErrorSchema,
} from '../../../src/modules/beneficiaries/schemas/beneficiary-error.schema.js';
import { beneficiaryListResponseSchema } from '../../../src/modules/beneficiaries/schemas/beneficiary-list-response.schema.js';
import { beneficiaryResponseSchema } from '../../../src/modules/beneficiaries/schemas/beneficiary-response.schema.js';
import {
  beneficiaryImportResponseSchema,
  beneficiaryImportValidationSchema,
} from '../../../src/modules/beneficiaries/schemas/beneficiary-import-response.schema.js';
import {
  IMPORT_COLUMNS,
  IMPORT_LIMITS,
  IMPORT_UPLOADS,
} from '../../../src/modules/beneficiaries/import/import-template.js';
import {
  IesDirectory,
  IesServiceDirectory,
} from '../../../src/modules/beneficiaries/ies-directory.js';
import { ProgramDirectory } from '../../../src/modules/beneficiaries/program-directory.js';
import { AccountInvitation } from '../../../src/modules/users/account-invitation.js';
import { StudentAccountDao } from '../../../src/modules/beneficiaries/dao/student-account.dao.js';
import { InMemoryStudentAccountDao } from '../../fakes/student-account-fakes.js';
import { IesModule } from '../../../src/modules/ies/ies.module.js';
import { beneficiaryValidationErrorSchema } from '../../../src/modules/beneficiaries/schemas/beneficiary-error.schema.js';
import {
  FakeProgramDirectory,
  InMemoryBeneficiaryDao,
  reference,
} from '../../fakes/beneficiary-fakes.js';
import {
  FakeTenantTransactionRunner,
  RecordingAuditLogger,
} from '../../fakes/recording-ports.js';
import { ImportOperationDao } from '../../../src/modules/beneficiaries/dao/import-operation.dao.js';
import { ImportIdempotencyService } from '../../../src/modules/beneficiaries/services/import-idempotency.service.js';
import { InMemoryImportOperationDao } from '../../fakes/in-memory-import-operations.js';
import { TestApi, type ApiSession } from '../../helpers/test-api.js';
import { buildXlsx, type CellInput } from '../../factories/xlsx-builder.js';

const programs = new FakeProgramDirectory();
const dao = new InMemoryBeneficiaryDao(programs);
const transactions = new FakeTenantTransactionRunner();
const audit = new RecordingAuditLogger();
const studentAccounts = new InMemoryStudentAccountDao();
const invitation = {
  send: async (_account: { id: string; email: string; name: string }) => true,
};

/**
 * The same routes as BeneficiariesModule, with the DAO and the tenant runner
 * in memory: e2e exercises HTTP, scope and registration rules without Postgres.
 */
@Module({
  imports: [IesModule],
  controllers: [BeneficiariesController, BeneficiaryImportController],
  providers: [
    ...BENEFICIARY_SERVICES,
    BeneficiaryImportService,
    ImportIdempotencyService,
    { provide: ImportOperationDao, useClass: InMemoryImportOperationDao },
    { provide: ProgramsService, useValue: {} },
    { provide: BeneficiaryDao, useValue: dao },
    { provide: TenantTransactionRunner, useValue: transactions },
    { provide: IesDirectory, useClass: IesServiceDirectory },
    { provide: ProgramDirectory, useValue: programs },
    { provide: StudentAccountDao, useValue: studentAccounts },
    { provide: AccountInvitation, useValue: invitation },
  ],
})
class InMemoryBeneficiariesModule {}

describe('Beneficiaries (e2e)', () => {
  let api: TestApi;
  let admin: ApiSession;
  let iesA: string;
  let iesB: string;
  let programA: string;
  let programB: string;
  let inactiveProgram: string;
  let shortProgram: string;

  const validBeneficiary = {
    fullName: 'Test Student',
    documentNumber: '1000000001',
    email: 'student@example.com',
    phone: '3001234567',
    originSchool: 'Test School',
    iesId: '',
    programId: '',
    currentSemester: 1,
    admissionDate: '2026-08-01',
    cohortYear: 2026,
  };

  beforeAll(async () => {
    api = await TestApi.start([InMemoryBeneficiariesModule], (builder) =>
      builder.overrideProvider(AuditLogger).useValue(audit),
    );
    admin = await api.signInAs(Role.ADMIN);
    iesA = await createIes('IES A', '900000001-1');
    iesB = await createIes('IES B', '900000002-2');

    programA = 'program-a';
    programB = 'program-b';
    inactiveProgram = 'program-inactive';
    shortProgram = 'program-short';
    programs.programs.set(programA, reference(programA, iesA));
    programs.programs.set(programB, reference(programB, iesB));
    programs.programs.set(
      inactiveProgram,
      reference(inactiveProgram, iesA, { active: false }),
    );
    programs.programs.set(
      shortProgram,
      reference(shortProgram, iesA, { durationSemesters: 4 }),
    );
    validBeneficiary.iesId = iesA;
    validBeneficiary.programId = programA;
  });

  afterAll(() => api?.close());

  /** Registers an IES through the HU-01 API and returns its id. */
  async function createIes(name: string, taxId: string): Promise<string> {
    const response = await admin.post('/ies', { name, taxId }).expect(201);
    return (response.body as { id: string }).id;
  }

  /** Registers one beneficiary and returns its id. */
  async function register(
    session: ApiSession,
    documentNumber: string,
    overrides: object = {},
  ): Promise<string> {
    const response = await session
      .post('/beneficiaries')
      .send({
        ...validBeneficiary,
        email: `${documentNumber}@example.com`,
        documentNumber,
        ...overrides,
      })
      .expect(201);
    return (response.body as { id: string }).id;
  }

  /** Standard error body with a single string message. */
  const expectError = (body: unknown, statusCode: number) =>
    expect(httpErrorSchema.parse(body).statusCode).toBe(statusCode);

  it('should allow supervisors to read beneficiaries without managing them', async () => {
    await api.anonymous().get('/beneficiaries').expect(401);
    const supervisor = await api.signInAs(Role.SUPERVISOR);
    const id = await register(admin, '1999999999');
    await supervisor.get('/beneficiaries').expect(200);
    await supervisor.get(`/beneficiaries/${id}`).expect(200);
    await supervisor.post('/beneficiaries').send(validBeneficiary).expect(403);
    await supervisor.patch(`/beneficiaries/${id}`).send({}).expect(403);
    await supervisor
      .patch(`/beneficiaries/${id}/status`)
      .send({
        status: 'SUSPENDED',
        cause: 'SUSPENSION',
        reason: 'Not a reversal',
        effectiveDate: '2026-12-11',
      })
      .expect(403);
    const student = await api.signInAs(
      Role.STUDENT,
      undefined,
      'student-reader',
    );
    await student.get('/beneficiaries').expect(403);
    await student.get(`/beneficiaries/${id}`).expect(403);
  });

  it('should register a beneficiary in the production module', () => {
    const controllers: unknown = Reflect.getMetadata(
      'controllers',
      BeneficiariesModule,
    );

    expect(controllers).toContain(BeneficiaryImportController);
  });

  it('should persist a valid beneficiary as ACTIVE', async () => {
    const response = await admin
      .post('/beneficiaries')
      .send(validBeneficiary)
      .expect(201);

    expect(beneficiaryResponseSchema.parse(response.body)).toMatchObject({
      ...validBeneficiary,
      status: 'ACTIVE',
    });
    expect(transactions.iesIds).toContain(iesA);
    expect(audit.entries.at(-1)).toMatchObject({
      action: 'CREATE',
      entity: 'beneficiary',
      iesId: iesA,
    });
  });

  it('should return 400 for an invalid email', async () => {
    const response = await admin
      .post('/beneficiaries')
      .send({ ...validBeneficiary, email: 'invalid-email' })
      .expect(400);

    expect(
      beneficiaryValidationErrorSchema
        .parse(response.body)
        .message.some((message) => message.startsWith('email:')),
    ).toBe(true);
  });

  it('should return 400 for a negative semester', async () => {
    const failure = await admin
      .post('/beneficiaries')
      .send({ ...validBeneficiary, currentSemester: -1 })
      .expect(400);
    expect(failure.body).toMatchObject({
      statusCode: 400,
      message: expect.anything(),
    });
  });

  it('should reject a semester beyond the program duration', async () => {
    const failure = await admin
      .post('/beneficiaries')
      .send({
        ...validBeneficiary,
        programId: shortProgram,
        currentSemester: 5,
      })
      .expect(400);
    expect(failure.body).toMatchObject({
      statusCode: 400,
      message: expect.anything(),
    });
  });

  it('should reject an inactive program', async () => {
    const failure = await admin
      .post('/beneficiaries')
      .send({ ...validBeneficiary, programId: inactiveProgram })
      .expect(409);
    expect(failure.body).toMatchObject({
      statusCode: 409,
      message: expect.anything(),
    });
  });

  it('should return 400 for a missing document number', async () => {
    const failure = await admin
      .post('/beneficiaries')
      .send({ ...validBeneficiary, documentNumber: undefined })
      .expect(400);
    expect(failure.body).toMatchObject({
      statusCode: 400,
      message: expect.anything(),
    });
  });

  it('should reject unknown properties', async () => {
    const failure = await admin
      .post('/beneficiaries')
      .send({ ...validBeneficiary, role: 'ADMIN' })
      .expect(400);
    expect(failure.body).toMatchObject({
      statusCode: 400,
      message: expect.anything(),
    });
  });

  it('should return multiple validation errors', async () => {
    const response = await admin
      .post('/beneficiaries')
      .send({
        ...validBeneficiary,
        fullName: '   ',
        email: 'invalid-email',
        currentSemester: -1,
      })
      .expect(400);

    expect(
      beneficiaryValidationErrorSchema.parse(response.body).message,
    ).toHaveLength(3);
  });

  it('should accept a name with surrounding spaces', async () => {
    const saved = await admin
      .post('/beneficiaries')
      .send({
        ...validBeneficiary,
        documentNumber: '1000000009',
        email: '1000000009@example.com',
        fullName: '  Test Student  ',
      })
      .expect(201);
    expect(saved.body).toMatchObject({ fullName: 'Test Student' });
  });

  it('should reject an invalid admission date', async () => {
    const failure = await admin
      .post('/beneficiaries')
      .send({ ...validBeneficiary, admissionDate: '2026-02-30' })
      .expect(400);
    expect(failure.body).toMatchObject({
      statusCode: 400,
      message: expect.anything(),
    });
  });

  it('should answer 409 for a document registered in any IES', async () => {
    await register(admin, '1000000002', { programId: programB, iesId: iesB });

    const failure = await admin
      .post('/beneficiaries')
      .send({ ...validBeneficiary, documentNumber: '1000000002' })
      .expect(409);
    expect(failure.body).toMatchObject({
      statusCode: 409,
      message: expect.anything(),
    });
  });

  it('should hide another IES from an operator when registering', async () => {
    const operator = await api.signInAs(Role.IES_OPERATOR, iesA);

    await operator
      .post('/beneficiaries')
      .send({ ...validBeneficiary, iesId: iesB, programId: programB })
      .expect(404);
  });

  it('should list the beneficiaries of the user scope', async () => {
    const response = await admin
      .get('/beneficiaries')
      .query({ page: '1', limit: '20' })
      .expect(200);

    const page = beneficiaryListResponseSchema.parse(response.body);
    expect(page.meta.total).toBeGreaterThan(0);
  });

  it('should reject invalid pagination', async () => {
    const failure = await admin
      .get('/beneficiaries')
      .query({ page: '0' })
      .expect(400);
    expect(failure.body).toMatchObject({
      statusCode: 400,
      message: expect.anything(),
    });
  });

  it('should filter the list by name', async () => {
    const response = await admin
      .get('/beneficiaries')
      .query({ search: 'Test Student', iesId: iesA })
      .expect(200);

    expect(
      beneficiaryListResponseSchema.parse(response.body).data.length,
    ).toBeGreaterThan(0);
  });

  it('should keep an operator inside its IES when it filters by another', async () => {
    const operator = await api.signInAs(Role.IES_OPERATOR, iesA);

    const response = await operator
      .get('/beneficiaries')
      .query({ iesId: iesB })
      .expect(200);

    expect(beneficiaryListResponseSchema.parse(response.body)).toEqual({
      data: [],
      meta: {
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 0,
        hasNext: false,
        hasPrev: false,
      },
    });
  });

  it('should list its own IES for an operator', async () => {
    const operator = await api.signInAs(Role.IES_OPERATOR, iesA);

    const response = await operator.get('/beneficiaries').expect(200);
    expect(
      beneficiaryListResponseSchema
        .parse(response.body)
        .data.every(({ iesId }) => iesId === iesA),
    ).toBe(true);
  });

  it('should get a stored beneficiary by id', async () => {
    const id = await register(admin, '1000000003');
    const response = await admin.get(`/beneficiaries/${id}`).expect(200);

    expect(beneficiaryResponseSchema.parse(response.body).id).toBe(id);
  });

  it('should answer 404 for a beneficiary outside the operator scope', async () => {
    const id = await register(admin, '1000000004', {
      iesId: iesB,
      programId: programB,
    });
    const operator = await api.signInAs(Role.IES_OPERATOR, iesA);

    await operator.get(`/beneficiaries/${id}`).expect(404);
    await operator
      .patch(`/beneficiaries/${id}`)
      .send({ phone: '3007654321' })
      .expect(404);
    await operator
      .patch(`/beneficiaries/${id}/status`)
      .send({
        status: 'SUSPENDED',
        cause: 'SUSPENSION',
        reason: 'Review',
        effectiveDate: '2026-12-11',
      })
      .expect(404);
  });

  it('should reject whitespace-only identifiers', async () => {
    const failure = await admin.get('/beneficiaries/%20%20').expect(400);
    expect(failure.body).toMatchObject({
      statusCode: 400,
      message: expect.anything(),
    });
  });

  it('should update a stored beneficiary', async () => {
    const id = await register(admin, '1000000005');
    const response = await admin
      .patch(`/beneficiaries/${id}`)
      .send({ phone: '3007654321' })
      .expect(200);

    expect(beneficiaryResponseSchema.parse(response.body).phone).toBe(
      '3007654321',
    );
  });

  it('should reject a duplicate account email and update the student account', async () => {
    const firstId = await register(admin, '1000000051', {
      email: 'shared@example.com',
    });
    const secondId = await register(admin, '1000000052', {
      email: 'second@example.com',
    });
    await admin
      .patch(`/beneficiaries/${secondId}`)
      .send({ email: 'shared@example.com' })
      .expect(409);
    await admin
      .patch(`/beneficiaries/${firstId}`)
      .send({ email: 'changed@example.com' })
      .expect(200);
    expect(studentAccounts.rows.get(firstId)?.email).toBe(
      'changed@example.com',
    );
  });

  it('should reject empty and restricted beneficiary updates', async () => {
    const id = await register(admin, '1000000006');

    const failure = await admin
      .patch(`/beneficiaries/${id}`)
      .send({})
      .expect(400);
    expect(failure.body).toMatchObject({
      statusCode: 400,
      message: expect.anything(),
    });
    await admin
      .patch(`/beneficiaries/${id}`)
      .send({ currentSemester: 5 })
      .expect(400);
  });

  it('requires administrator authorization and justification for enrollment corrections', async () => {
    const id = await register(admin, '1000000201');
    const path = `/beneficiaries/${id}`;
    const operator = await api.signInAs(Role.IES_OPERATOR, iesA);
    const change = {
      programId: shortProgram,
      currentSemester: 3,
      reason: 'Correct enrollment',
    };
    await operator.patch(path).send(change).expect(403);
    await admin
      .patch(path)
      .send({ ...change, programId: programB })
      .expect(404);
    const result = await admin.patch(path).send(change).expect(200);
    expect(result.body).toMatchObject({
      programId: shortProgram,
      currentSemester: 3,
    });
    expect(audit.entries.at(-1)).toMatchObject({
      reason: change.reason,
      oldValue: { currentSemester: 1 },
      newValue: { currentSemester: 3 },
    });
  });

  it('allows the Secretariat to reverse a loss without automatically reactivating the student', async () => {
    const id = await register(admin, '1000000202');
    const path = `/beneficiaries/${id}/status`;
    const operator = await api.signInAs(Role.IES_OPERATOR, iesA);
    const supervisor = await api.signInAs(Role.SUPERVISOR);
    const suspended = {
      status: 'SUSPENDED',
      cause: 'SUSPENSION',
      reason: 'Review',
      effectiveDate: '2026-12-11',
    };
    const loss = { ...suspended, status: 'WITHDRAWN', cause: 'BENEFIT_LOSS' };
    await admin.patch(path).send(suspended).expect(200);
    // The loss is a Secretariat decision too (F-BEN-011).
    await operator.patch(path).send(loss).expect(403);
    const lost = await admin.patch(path).send(loss).expect(200);
    expect(lost.body).toMatchObject({
      status: 'WITHDRAWN',
      statusCause: 'BENEFIT_LOSS',
    });
    await operator.patch(path).send(suspended).expect(403);
    const restored = await supervisor.patch(path).send(suspended).expect(200);
    expect(restored.body).toMatchObject({
      status: 'SUSPENDED',
      statusCause: 'SUSPENSION',
    });
    await supervisor
      .patch(path)
      .send({ ...suspended, status: 'ACTIVE', cause: undefined })
      .expect(403);
  });

  it('keeps a voluntary withdrawal final, even for the Secretariat', async () => {
    const id = await register(admin, '1000000203');
    const path = `/beneficiaries/${id}/status`;
    const operator = await api.signInAs(Role.IES_OPERATOR, iesA);
    const supervisor = await api.signInAs(Role.SUPERVISOR);
    const withdrawn = {
      status: 'WITHDRAWN',
      cause: 'WITHDRAWAL',
      reason: 'Left the program',
      effectiveDate: '2026-12-11',
    };
    await operator.patch(path).send(withdrawn).expect(200);
    const reopen = { ...withdrawn, status: 'SUSPENDED', cause: 'SUSPENSION' };
    await supervisor.patch(path).send(reopen).expect(403);
    await admin.patch(path).send(reopen).expect(409);
  });

  it('should change the status of a stored beneficiary', async () => {
    const id = await register(admin, '1000000007');
    const response = await admin
      .patch(`/beneficiaries/${id}/status`)
      .send({
        status: 'SUSPENDED',
        cause: 'DEFERRAL',
        reason: 'Academic suspension',
        effectiveDate: '2026-12-11',
      })
      .expect(200);

    expect(beneficiaryResponseSchema.parse(response.body)).toMatchObject({
      status: 'SUSPENDED',
      statusCause: 'DEFERRAL',
    });
    expect(dao.history.at(-1)).toMatchObject({
      previousStatus: 'ACTIVE',
      newStatus: 'SUSPENDED',
      newCause: 'DEFERRAL',
      changedById: audit.entries.at(-1)?.userId,
    });
  });

  it('should reject invalid and disallowed status changes', async () => {
    const id = await register(admin, '1000000008');

    const failure = await admin
      .patch(`/beneficiaries/${id}/status`)
      .send({
        status: 'UNKNOWN',
        reason: 'Invalid status',
        effectiveDate: '2026-12-11',
      })
      .expect(400);
    expect(failure.body).toMatchObject({
      statusCode: 400,
      message: expect.anything(),
    });
    await admin
      .patch(`/beneficiaries/${id}/status`)
      .send({
        status: 'WITHDRAWN',
        cause: 'BENEFIT_LOSS',
        reason: 'Too late',
        effectiveDate: '2026-12-11',
      })
      .expect(409);
    await admin
      .patch(`/beneficiaries/${id}/status`)
      .send({
        status: 'WITHDRAWN',
        reason: 'Missing cause',
        effectiveDate: '2026-12-11',
      })
      .expect(400);
  });

  describe('POST /beneficiaries/import', () => {
    const workbookRow = (
      documentNumber: string,
      iesId = iesA,
      programId = programA,
      currentSemester = 1,
    ): CellInput[] => {
      const values = {
        ...validBeneficiary,
        sex: 'NOT_REPORTED',
        documentNumber,
        email: `${documentNumber}@example.com`,
        iesId,
        programId,
        currentSemester,
      };
      return IMPORT_COLUMNS.map((column) => values[column]);
    };

    const workbook = (...rows: CellInput[][]) =>
      Buffer.from(buildXlsx({ rows: [[...IMPORT_COLUMNS], ...rows] }));

    const upload = (session: ApiSession, file: Buffer, name = 'list.xlsx') =>
      session.post('/beneficiaries/import').attach('file', file, name);

    it('should require a role that manages students', async () => {
      const file = workbook(workbookRow('1'));
      const anonymous = await upload(api.anonymous(), file).expect(401);
      const supervisor = await upload(
        await api.signInAs(Role.SUPERVISOR),
        file,
      ).expect(403);

      expect(unauthorizedErrorSchema.safeParse(anonymous.body).success).toBe(
        true,
      );
      expect(forbiddenErrorSchema.safeParse(supervisor.body).success).toBe(
        true,
      );
    });

    it('should return 400 without a file or with a file that is not XLSX', async () => {
      const missing = await admin.post('/beneficiaries/import').expect(400);
      const csv = await upload(
        admin,
        Buffer.from('fullName\nAna'),
        'list.csv',
      ).expect(400);
      const notZip = await upload(admin, Buffer.from('not a zip')).expect(400);

      expectError(missing.body, 400);
      expectError(csv.body, 400);
      expectError(notZip.body, 400);
    });

    it('should return 413 for a file larger than 2 MiB', async () => {
      const response = await upload(
        admin,
        Buffer.alloc(IMPORT_LIMITS.maxFileBytes + 1),
      ).expect(413);

      expectError(response.body, 413);
    });

    it('should import valid rows and report a duplicate row', async () => {
      await register(admin, '2000000001');

      const response = await upload(
        admin,
        workbook(
          workbookRow('2000000002'),
          workbookRow('2000000001'),
          workbookRow('2000000003'),
        ),
      ).expect(200);

      expect(
        beneficiaryImportResponseSchema.parse(response.body),
      ).toMatchObject({
        totalRows: 3,
        validRows: 3,
        importedRows: 2,
        rejectedRows: 1,
        rejected: [{ row: 3, reason: 'ALREADY_REGISTERED' }],
      });
    });

    it('should reject rows of another IES for an operator', async () => {
      const operator = await api.signInAs(Role.IES_OPERATOR, iesA);

      const response = await upload(
        operator,
        workbook(
          workbookRow('1', iesB, programB),
          workbookRow('2', iesB, programB),
        ),
      ).expect(200);

      expect(
        beneficiaryImportResponseSchema.parse(response.body),
      ).toMatchObject({
        totalRows: 2,
        validRows: 2,
        importedRows: 0,
        rejectedRows: 2,
        rejected: [
          { row: 2, reason: 'NOT_FOUND' },
          { row: 3, reason: 'NOT_FOUND' },
        ],
      });
    });

    it('should reject an inactive program and an out-of-range semester', async () => {
      const response = await upload(
        admin,
        workbook(
          workbookRow('2000000004', iesA, inactiveProgram),
          workbookRow('2000000005', iesA, shortProgram, 5),
        ),
      ).expect(200);

      expect(
        beneficiaryImportResponseSchema.parse(response.body),
      ).toMatchObject({
        importedRows: 0,
        rejected: [
          { row: 2, reason: 'NOT_FOUND' },
          { row: 3, reason: 'INVALID_ROW' },
        ],
      });
    });

    it('should report invalid rows without importing anything', async () => {
      const invalid = workbookRow('2000000006');
      invalid[IMPORT_COLUMNS.indexOf('email')] = 'not-an-email';

      const response = await upload(admin, workbook(invalid)).expect(200);

      expect(
        beneficiaryImportResponseSchema.parse(response.body),
      ).toMatchObject({
        importedRows: 0,
        rejected: [{ row: 2, reason: 'INVALID_ROW' }],
      });
    });

    describe('concurrent uploads', () => {
      const review = (session: ApiSession, file: Buffer) =>
        session
          .post('/beneficiaries/import/validate')
          .attach('file', file, 'list.xlsx');
      /** Rows whose document starts with 77 wait in the service until `release`. */
      const holdInService = () => {
        let release = () => {};
        const released = new Promise<void>((resolve) => {
          release = resolve;
        });
        const waiting: Array<{ count: number; resolve: () => void }> = [];
        let entered = 0;
        const isEmailInUse = studentAccounts.isEmailInUse.bind(studentAccounts);
        const spy = vi
          .spyOn(studentAccounts, 'isEmailInUse')
          .mockImplementation(async (email) => {
            if (!email.startsWith('77')) return isEmailInUse(email);
            entered += 1;
            for (const wait of waiting)
              if (wait.count === entered) wait.resolve();
            await released;
            return false;
          });
        return {
          /** Resolves once `count` held rows are inside the service. */
          reached: (count: number) =>
            new Promise<void>((resolve) => {
              if (entered >= count) resolve();
              else waiting.push({ count, resolve });
            }),
          release: () => {
            release();
            spy.mockRestore();
          },
        };
      };
      const expectTooManyUploads = (response: {
        body: unknown;
        headers: Record<string, string>;
      }) => {
        expectError(response.body, 429);
        expect(response.headers['retry-after']).toBe(
          String(IMPORT_UPLOADS.retryAfterSeconds),
        );
      };

      it('should answer 429 on both routes while the permits are taken, and accept uploads again afterwards', async () => {
        const held = holdInService();
        const running = [
          review(admin, workbook(workbookRow('7700000001'))),
          upload(admin, workbook(workbookRow('7700000002'))),
        ].map((test) => test.then((response) => response.status));
        await held.reached(IMPORT_UPLOADS.capacity);

        expectTooManyUploads(
          await review(admin, workbook(workbookRow('7600000001'))).expect(429),
        );
        expectTooManyUploads(
          await upload(admin, workbook(workbookRow('7600000002'))).expect(429),
        );
        // Other routes are not limited.
        await admin.get('/beneficiaries').expect(200);
        expect(dao.rows.has('7600000002')).toBe(false);

        held.release();
        await expect(Promise.all(running)).resolves.toEqual([200, 200]);
        await review(admin, workbook(workbookRow('7600000003'))).expect(200);
      });

      it('should return the permit of an upload the client abandons halfway', async () => {
        const held = holdInService();
        const parked = review(admin, workbook(workbookRow('7700000011'))).then(
          (response) => response.status,
        );
        await held.reached(1);
        // An upload that never ends, sent while the server listens for the
        // parked review. The probe answers 429 once both hold a permit.
        const target = admin.post('/beneficiaries/import/validate');
        const abandoned = httpRequest(target.url, {
          method: 'POST',
          headers: {
            Authorization: String(target.get('Authorization')),
            'Content-Type': 'multipart/form-data; boundary=held',
          },
        });
        abandoned.on('error', () => undefined);
        abandoned.write(
          '--held\r\nContent-Disposition: form-data; name="file"; filename="list.xlsx"\r\n\r\nPK',
        );
        const probe = () =>
          review(admin, workbook(workbookRow('7600000011'))).then(
            (response) => response.status,
          );
        await vi.waitFor(async () => expect(await probe()).toBe(429), {
          timeout: 5_000,
        });

        abandoned.destroy();

        await vi.waitFor(async () => expect(await probe()).toBe(200), {
          timeout: 5_000,
        });
        held.release();
        await expect(parked).resolves.toBe(200);
      });
    });

    describe('POST /beneficiaries/import/validate', () => {
      const review = (session: ApiSession, file: Buffer, name = 'list.xlsx') =>
        session
          .post('/beneficiaries/import/validate')
          .attach('file', file, name);

      it('should require a role that manages students', async () => {
        const file = workbook(workbookRow('1'));
        const anonymous = await review(api.anonymous(), file).expect(401);
        const supervisor = await review(
          await api.signInAs(Role.SUPERVISOR),
          file,
        ).expect(403);

        expect(unauthorizedErrorSchema.safeParse(anonymous.body).success).toBe(
          true,
        );
        expect(forbiddenErrorSchema.safeParse(supervisor.body).success).toBe(
          true,
        );
      });

      it('should return 400 without a file or with a file that is not XLSX', async () => {
        const missing = await admin
          .post('/beneficiaries/import/validate')
          .expect(400);
        const notZip = await review(admin, Buffer.from('not a zip')).expect(
          400,
        );

        expectError(missing.body, 400);
        expectError(notZip.body, 400);
      });

      it('should report the rows the import would reject without storing any', async () => {
        await register(admin, '3000000001');
        const stored = dao.rows.size;

        const response = await review(
          admin,
          workbook(
            workbookRow('3000000002'),
            workbookRow('3000000001'),
            workbookRow('3000000002'),
          ),
        ).expect(200);

        expect(
          beneficiaryImportValidationSchema.parse(response.body),
        ).toStrictEqual({
          totalRows: 3,
          validRows: 1,
          rejectedRows: 2,
          rejected: [
            expect.objectContaining({ row: 3, reason: 'ALREADY_REGISTERED' }),
            expect.objectContaining({ row: 4, reason: 'DUPLICATE_IN_FILE' }),
          ],
        });
        expect(dao.rows.size).toBe(stored);
      });
    });
  });

  it('downloads the template only for authorized staff', async () => {
    const supervisor = await api.signInAs(Role.SUPERVISOR);
    await supervisor.get('/beneficiaries/import/template').expect(403);
    const response = await admin
      .get('/beneficiaries/import/template')
      .responseType('blob')
      .expect(200);
    expect(response.headers['content-disposition']).toContain(
      'beneficiarios.xlsx',
    );
  });
});
