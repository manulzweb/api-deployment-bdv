import { Role } from '../src/common/enums/index.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BeneficiariesModule } from '../src/modules/beneficiaries/beneficiaries.module.js';
import { TestApi, type ApiSession } from './support/test-api.js';
import {
  beneficiaryValidationErrorSchema,
  beneficiaryNotImplementedErrorSchema,
} from '../src/modules/beneficiaries/schemas/beneficiary-error.schema.js';
import { beneficiaryListResponseSchema } from '../src/modules/beneficiaries/schemas/beneficiary-list-response.schema.js';
import { beneficiaryImportResponseSchema } from '../src/modules/beneficiaries/schemas/beneficiary-import-response.schema.js';
import {
  forbiddenErrorSchema,
  httpErrorSchema,
  unauthorizedErrorSchema,
} from '../src/modules/beneficiaries/schemas/beneficiary-error.schema.js';
import { BeneficiaryImportController } from '../src/modules/beneficiaries/beneficiary-import.controller.js';
import {
  IMPORT_COLUMNS,
  IMPORT_LIMITS,
} from '../src/modules/beneficiaries/import/import-template.js';
import { buildXlsx, type CellInput } from './support/xlsx-builder.js';

/**
 * The import route is not registered by BeneficiariesModule until its
 * contract is approved; the tests mount its controller on their own.
 */
class ProposedImportRouteModule {}
const ProposedImportRoute = {
  module: ProposedImportRouteModule,
  imports: [BeneficiariesModule],
  controllers: [BeneficiaryImportController],
};

describe('Beneficiaries (e2e)', () => {
  let api: TestApi;
  let admin: ApiSession;
  let iesA: string;
  let iesB: string;

  const validBeneficiary = {
    fullName: 'Test Student',
    documentNumber: '1000000001',
    email: 'student@example.com',
    phone: '3001234567',
    originSchool: 'Test School',
    iesId: '',
    programId: 'program-example-id',
    currentSemester: 1,
    admissionDate: '2026-08-01',
    cohortYear: 2026,
  };

  beforeAll(async () => {
    api = await TestApi.start([BeneficiariesModule, ProposedImportRoute]);
    admin = await api.signInAs(Role.ADMIN);
    iesA = await createIes('IES A', '900000001-1');
    iesB = await createIes('IES B', '900000002-2');
    validBeneficiary.iesId = iesA;
  });

  /** Registers an IES through the HU-01 API and returns its id. */
  async function createIes(name: string, taxId: string): Promise<string> {
    const response = await admin.post('/ies', { name, taxId }).expect(201);
    return (response.body as { id: string }).id;
  }

  afterAll(() => api?.close());

  it('should require a role that manages students', async () => {
    await api.anonymous().get('/beneficiaries').expect(401);
    const supervisor = await api.signInAs(Role.SUPERVISOR);
    await supervisor.get('/beneficiaries').expect(403);
  });

  it('should return 501 for valid beneficiary data', async () => {
    const response = await admin
      .post('/beneficiaries')
      .send(validBeneficiary)
      .expect(501);

    expect(
      beneficiaryNotImplementedErrorSchema.safeParse(response.body).success,
    ).toBe(true);
  });

  it('should return 400 for an invalid email', async () => {
    const response = await admin
      .post('/beneficiaries')
      .send({
        ...validBeneficiary,
        email: 'invalid-email',
      })
      .expect(400);

    const error = beneficiaryValidationErrorSchema.parse(response.body);

    expect(error.message.some((message) => message.startsWith('email:'))).toBe(
      true,
    );
  });

  it('should return 400 for a negative semester', async () => {
    await admin
      .post('/beneficiaries')
      .send({
        ...validBeneficiary,
        currentSemester: -1,
      })
      .expect(400);
  });

  it('should return 400 for a missing document number', async () => {
    await admin
      .post('/beneficiaries')
      .send({
        ...validBeneficiary,
        documentNumber: undefined,
      })
      .expect(400);
  });

  it('should reject unknown properties', async () => {
    await admin
      .post('/beneficiaries')
      .send({
        ...validBeneficiary,
        role: 'ADMIN',
      })
      .expect(400);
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

    const error = beneficiaryValidationErrorSchema.parse(response.body);

    expect(error.message).toHaveLength(3);

    expect(
      error.message.some((message) => message.startsWith('fullName:')),
    ).toBe(true);

    expect(error.message.some((message) => message.startsWith('email:'))).toBe(
      true,
    );

    expect(
      error.message.some((message) => message.startsWith('currentSemester:')),
    ).toBe(true);
  });

  it('should accept a name with surrounding spaces', async () => {
    await admin
      .post('/beneficiaries')
      .send({
        ...validBeneficiary,
        fullName: '  Test Student  ',
      })
      .expect(501);
  });

  it('should reject an invalid admission date', async () => {
    await admin
      .post('/beneficiaries')
      .send({
        ...validBeneficiary,
        admissionDate: '2026-02-30',
      })
      .expect(400);
  });
  it('should accept valid list parameters', async () => {
    await admin
      .get('/beneficiaries')
      .query({ page: '1', limit: '20' })
      .expect(501);
  });

  it('should reject invalid pagination', async () => {
    await admin.get('/beneficiaries').query({ page: '0' }).expect(400);
  });

  it('should accept a valid beneficiary identifier', async () => {
    await admin.get('/beneficiaries/beneficiary-1').expect(501);
  });

  it('should reject whitespace-only identifiers', async () => {
    await admin.get('/beneficiaries/%20%20').expect(400);
  });

  it('should accept valid beneficiary updates', async () => {
    await admin
      .patch('/beneficiaries/beneficiary-1')
      .send({
        phone: '3007654321',
      })
      .expect(501);
  });

  it('should reject empty beneficiary updates', async () => {
    await admin.patch('/beneficiaries/beneficiary-1').send({}).expect(400);
  });

  it('should reject restricted beneficiary updates', async () => {
    await admin
      .patch('/beneficiaries/beneficiary-1')
      .send({
        currentSemester: 5,
      })
      .expect(400);
  });

  it('should accept valid status changes', async () => {
    await admin
      .patch('/beneficiaries/beneficiary-1/status')
      .send({
        status: 'SUSPENDED',
        reason: 'Academic suspension',
        effectiveDate: '2026-12-11',
      })
      .expect(501);
  });

  it('should return 404 for an IES that does not exist', async () => {
    await admin
      .post('/beneficiaries')
      .send({ ...validBeneficiary, iesId: 'ies-missing' })
      .expect(404);
  });

  it('should hide another IES from an operator when registering', async () => {
    const operator = await api.signInAs(Role.IES_OPERATOR, iesA);

    await operator
      .post('/beneficiaries')
      .send({ ...validBeneficiary, iesId: iesB })
      .expect(404);
  });

  it('should keep an operator inside its IES when it filters by another', async () => {
    const operator = await api.signInAs(Role.IES_OPERATOR, iesA);

    const response = await operator
      .get('/beneficiaries')
      .query({ iesId: iesB })
      .expect(200);

    expect(beneficiaryListResponseSchema.parse(response.body)).toEqual({
      data: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });
  });

  it('should return 501 for an operator listing its own IES', async () => {
    const operator = await api.signInAs(Role.IES_OPERATOR, iesA);

    await operator.get('/beneficiaries').expect(501);
  });

  it('should reject invalid status changes', async () => {
    await admin
      .patch('/beneficiaries/beneficiary-1/status')
      .send({
        status: 'UNKNOWN',
        reason: 'Invalid status',
        effectiveDate: '2026-12-11',
      })
      .expect(400);
  });

  describe('POST /beneficiaries/import (proposed contract)', () => {
    const workbookRow = (
      iesId: string,
      documentNumber: string,
    ): CellInput[] => {
      const values = { ...validBeneficiary, iesId, documentNumber };
      return IMPORT_COLUMNS.map((column) => values[column]);
    };

    const workbook = (...rows: CellInput[][]) =>
      Buffer.from(buildXlsx({ rows: [[...IMPORT_COLUMNS], ...rows] }));

    const upload = (session: ApiSession, file: Buffer, name = 'list.xlsx') =>
      session.post('/beneficiaries/import').attach('file', file, name);

    /** Error body with a single string message, as Swagger documents it. */
    const expectError = (body: unknown, statusCode: number) =>
      expect(httpErrorSchema.parse(body).statusCode).toBe(statusCode);

    it('should not be registered by the production module yet', () => {
      const controllers: unknown = Reflect.getMetadata(
        'controllers',
        BeneficiariesModule,
      );

      expect(controllers).not.toContain(BeneficiaryImportController);
    });

    it('should require a role that manages students', async () => {
      const file = workbook(workbookRow(iesA, '1'));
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

    it('should return 400 without a file', async () => {
      const response = await admin.post('/beneficiaries/import').expect(400);

      expectError(response.body, 400);
    });

    it('should return 400 for a file that is not an XLSX workbook', async () => {
      const csv = await upload(
        admin,
        Buffer.from('fullName\nAna'),
        'list.csv',
      ).expect(400);
      const notZip = await upload(admin, Buffer.from('not a zip')).expect(400);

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

    it('should reject every row of another IES for an operator', async () => {
      const operator = await api.signInAs(Role.IES_OPERATOR, iesA);

      const response = await upload(
        operator,
        workbook(workbookRow(iesB, '1'), workbookRow(iesB, '2')),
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

    it('should report invalid rows without importing anything', async () => {
      const invalid = workbookRow(iesA, '1');
      invalid[IMPORT_COLUMNS.indexOf('email')] = 'not-an-email';

      const response = await upload(admin, workbook(invalid)).expect(200);

      expect(
        beneficiaryImportResponseSchema.parse(response.body),
      ).toMatchObject({
        importedRows: 0,
        rejected: [{ row: 2, reason: 'INVALID_ROW' }],
      });
    });

    it('should return 501 instead of claiming an import while persistence is pending', async () => {
      const response = await upload(
        admin,
        workbook(workbookRow(iesA, '1')),
      ).expect(501);

      expect(
        beneficiaryNotImplementedErrorSchema.safeParse(response.body).success,
      ).toBe(true);
    });
  });
});
