import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Role } from '../src/modules/auth/index.js';
import { BeneficiariesModule } from '../src/modules/beneficiaries/beneficiaries.module.js';
import { TestApi, type ApiSession } from './support/test-api.js';
import {
  beneficiaryValidationErrorSchema,
  beneficiaryNotImplementedErrorSchema,
} from '../src/modules/beneficiaries/schemas/beneficiary-error.schema.js';

describe('Beneficiaries (e2e)', () => {
  let api: TestApi;
  let admin: ApiSession;

  const validBeneficiary = {
    fullName: 'Test Student',
    documentNumber: '1000000001',
    email: 'student@example.com',
    phone: '3001234567',
    originSchool: 'Test School',
    iesId: 'ies-example-id',
    programId: 'program-example-id',
    currentSemester: 1,
    admissionDate: '2026-08-01',
    cohortYear: 2026,
  };

  beforeAll(async () => {
    api = await TestApi.start([BeneficiariesModule]);
    admin = await api.signInAs(Role.ADMIN);
  });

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
});
