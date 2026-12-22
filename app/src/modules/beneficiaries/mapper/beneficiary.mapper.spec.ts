import { describe, expect, it } from 'vitest';
import { BeneficiaryStatus } from '../../../common/enums/index.js';
import { toPage } from '../../../common/utils/to-page.js';
import { buildBeneficiary } from '../../../../test/fixtures/beneficiaries.js';
import {
  beneficiaryImportResponseSchema,
  beneficiaryImportValidationSchema,
} from '../schemas/beneficiary-import-response.schema.js';
import { beneficiaryListResponseSchema } from '../schemas/beneficiary-list-response.schema.js';
import { beneficiaryResponseSchema } from '../schemas/beneficiary-response.schema.js';
import { BeneficiaryMapper } from './beneficiary.mapper.js';

describe('BeneficiaryMapper', () => {
  it('maps every public field and the IES of the beneficiary', () => {
    const response = BeneficiaryMapper.toResponse(
      buildBeneficiary({ iesId: 'ies-b', programId: 'program-b' }),
    );

    expect(response).toEqual({
      id: 'beneficiary-1',
      fullName: 'Test Student',
      documentNumber: '1000000001',
      email: 'student@example.com',
      phone: '3001234567',
      sex: 'NOT_REPORTED',
      originSchool: 'Test School',
      iesId: 'ies-b',
      programId: 'program-b',
      currentSemester: 1,
      admissionDate: '2026-08-01',
      cohortYear: 2026,
      status: BeneficiaryStatus.ACTIVE,
      statusCause: null,
      createdAt: '2026-08-01T15:30:00.000Z',
      updatedAt: '2026-08-02T10:00:00.000Z',
    });
    expect(beneficiaryResponseSchema.safeParse(response).success).toBe(true);
  });

  it('keeps the admission day even when it starts at UTC midnight', () => {
    const response = BeneficiaryMapper.toResponse(
      buildBeneficiary({
        admissionDate: '2026-01-01',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      }),
    );

    expect(response.admissionDate).toBe('2026-01-01');
    expect(response.createdAt).toBe('2026-01-01T00:00:00.000Z');
  });

  it.each(Object.values(BeneficiaryStatus))('maps the %s status', (status) => {
    const response = BeneficiaryMapper.toResponse(buildBeneficiary({ status }));

    expect(response.status).toBe(status);
    expect(beneficiaryResponseSchema.safeParse(response).success).toBe(true);
  });

  it('does not leak fields outside the response contract', () => {
    const stored = { ...buildBeneficiary(), tenantSchema: 'ies_demo' };

    expect(BeneficiaryMapper.toResponse(stored)).not.toHaveProperty(
      'tenantSchema',
    );
  });

  it('maps an empty page', () => {
    const response = BeneficiaryMapper.toListResponse(
      toPage([], 0, { page: 1, limit: 20 }),
    );

    expect(response).toEqual({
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
    expect(beneficiaryListResponseSchema.safeParse(response).success).toBe(
      true,
    );
  });

  it('maps a page with beneficiaries and its pagination', () => {
    const response = BeneficiaryMapper.toListResponse(
      toPage(
        [buildBeneficiary(), buildBeneficiary({ id: 'beneficiary-2' })],
        5,
        { page: 2, limit: 2 },
      ),
    );

    expect(response.data.map(({ id }) => id)).toEqual([
      'beneficiary-1',
      'beneficiary-2',
    ]);
    expect(response.meta).toEqual({
      page: 2,
      limit: 2,
      total: 5,
      totalPages: 3,
      hasNext: true,
      hasPrev: true,
    });
    expect(beneficiaryListResponseSchema.safeParse(response).success).toBe(
      true,
    );
  });

  it('maps an import report with counts that match its lists', () => {
    const response = BeneficiaryMapper.toImportResponse({
      totalRows: 3,
      validRows: 2,
      imported: [{ row: 2, beneficiary: buildBeneficiary({ id: 'b-9' }) }],
      rejected: [
        {
          row: 3,
          reason: 'ALREADY_REGISTERED',
          errors: [{ field: 'documentNumber', message: 'In use.' }],
        },
        {
          row: 4,
          reason: 'INVALID_ROW',
          errors: [{ field: 'email', message: 'Invalid email address' }],
        },
      ],
    });

    expect(response).toMatchObject({
      totalRows: 3,
      validRows: 2,
      importedRows: 1,
      rejectedRows: 2,
      imported: [{ row: 2, id: 'b-9' }],
    });
    expect(JSON.stringify(response)).not.toContain('1000000001');
    expect(beneficiaryImportResponseSchema.safeParse(response).success).toBe(
      true,
    );
  });

  it('counts the rows of a review from its rejected rows', () => {
    const response = BeneficiaryMapper.toImportReviewResponse({
      totalRows: 3,
      rejected: [
        {
          row: 3,
          reason: 'DUPLICATE_IN_FILE',
          errors: [{ field: 'email', message: 'Repeated.' }],
        },
      ],
    });

    expect(response).toMatchObject({
      totalRows: 3,
      validRows: 2,
      rejectedRows: 1,
    });
    expect(beneficiaryImportValidationSchema.safeParse(response).success).toBe(
      true,
    );
  });
});
