import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';

import { describe, it, expect, beforeAll, afterAll } from 'vitest';

import request from 'supertest';

import { configureApp } from '../src/app.setup.js';
import { BeneficiariesModule } from '../src/beneficiaries/beneficiaries.module.js';

import {
  beneficiaryValidationErrorSchema,
  beneficiaryNotImplementedErrorSchema,
} from '../src/beneficiaries/schemas/beneficiary-error.schema.js';

describe('Beneficiaries (e2e)', () => {
  let app: NestExpressApplication;

  const validBeneficiary = {
    fullName: 'Estudiante de prueba',
    documentNumber: '1000000001',
    email: 'estudiante@example.com',
    phone: '3001234567',
    originSchool: 'Colegio de prueba',
    iesId: 'ies-example-id',
    programId: 'program-example-id',
    currentSemester: 1,
    admissionDate: '2026-08-01',
    cohortYear: 2026,
  };

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [BeneficiariesModule],
    }).compile();

    app = moduleFixture.createNestApplication<NestExpressApplication>();
    configureApp(app);

    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('should return 501 for valid beneficiary data', async () => {
    const response = await request(app.getHttpServer())
      .post('/beneficiaries')
      .send(validBeneficiary)
      .expect(501);

    expect(
      beneficiaryNotImplementedErrorSchema.safeParse(response.body).success,
    ).toBe(true);
  });

  it('should return 400 for an invalid email', async () => {
    const response = await request(app.getHttpServer())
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
    await request(app.getHttpServer())
      .post('/beneficiaries')
      .send({
        ...validBeneficiary,
        currentSemester: -1,
      })
      .expect(400);
  });

  it('should return 400 for a missing document number', async () => {
    await request(app.getHttpServer())
      .post('/beneficiaries')
      .send({
        ...validBeneficiary,
        documentNumber: undefined,
      })
      .expect(400);
  });

  it('should reject unknown properties', async () => {
    await request(app.getHttpServer())
      .post('/beneficiaries')
      .send({
        ...validBeneficiary,
        role: 'ADMIN',
      })
      .expect(400);
  });

  it('should return multiple validation errors', async () => {
    const response = await request(app.getHttpServer())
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
    await request(app.getHttpServer())
      .post('/beneficiaries')
      .send({
        ...validBeneficiary,
        fullName: '  Estudiante de prueba  ',
      })
      .expect(501);
  });

  it('should reject an invalid admission date', async () => {
    await request(app.getHttpServer())
      .post('/beneficiaries')
      .send({
        ...validBeneficiary,
        admissionDate: '2026-02-30',
      })
      .expect(400);
  });
  it('should accept valid list parameters', async () => {
    await request(app.getHttpServer())
      .get('/beneficiaries')
      .query({ page: '1', limit: '20' })
      .expect(501);
  });

  it('should reject invalid pagination', async () => {
    await request(app.getHttpServer())
      .get('/beneficiaries')
      .query({ page: '0' })
      .expect(400);
  });

  it('should accept a valid beneficiary identifier', async () => {
    await request(app.getHttpServer())
      .get('/beneficiaries/beneficiary-1')
      .expect(501);
  });

  it('should reject whitespace-only identifiers', async () => {
    await request(app.getHttpServer()).get('/beneficiaries/%20%20').expect(400);
  });

  it('should accept valid beneficiary updates', async () => {
    await request(app.getHttpServer())
      .patch('/beneficiaries/beneficiary-1')
      .send({
        phone: '3007654321',
      })
      .expect(501);
  });

  it('should reject empty beneficiary updates', async () => {
    await request(app.getHttpServer())
      .patch('/beneficiaries/beneficiary-1')
      .send({})
      .expect(400);
  });

  it('should reject restricted beneficiary updates', async () => {
    await request(app.getHttpServer())
      .patch('/beneficiaries/beneficiary-1')
      .send({
        currentSemester: 5,
      })
      .expect(400);
  });

  it('should accept valid status changes', async () => {
    await request(app.getHttpServer())
      .patch('/beneficiaries/beneficiary-1/status')
      .send({
        status: 'SUSPENDED',
        reason: 'Academic suspension',
        effectiveDate: '2026-12-11',
      })
      .expect(501);
  });

  it('should reject invalid status changes', async () => {
    await request(app.getHttpServer())
      .patch('/beneficiaries/beneficiary-1/status')
      .send({
        status: 'UNKNOWN',
        reason: 'Invalid status',
        effectiveDate: '2026-12-11',
      })
      .expect(400);
  });
});
