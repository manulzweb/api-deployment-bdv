import type { Page } from '../../../common/dto/page.js';
import type {
  Beneficiary,
  BeneficiaryImport,
  BeneficiaryImportReview,
} from '../beneficiaries.types.js';
import type {
  BeneficiaryImportResponseDto,
  BeneficiaryImportValidationDto,
} from '../dto/beneficiary-import-response.dto.js';
import type { BeneficiaryListResponseDto } from '../dto/beneficiary-list-response.dto.js';
import type { BeneficiaryResponseDto } from '../dto/beneficiary-response.dto.js';

/** Maps beneficiary entities to response DTOs. */
export const BeneficiaryMapper = {
  toResponse(beneficiary: Beneficiary): BeneficiaryResponseDto {
    return {
      id: beneficiary.id,
      fullName: beneficiary.fullName,
      documentNumber: beneficiary.documentNumber,
      email: beneficiary.email,
      phone: beneficiary.phone,
      originSchool: beneficiary.originSchool,
      iesId: beneficiary.iesId,
      programId: beneficiary.programId,
      currentSemester: beneficiary.currentSemester,
      // Already a calendar day: no conversion, so the day never shifts.
      admissionDate: beneficiary.admissionDate,
      cohortYear: beneficiary.cohortYear,
      status: beneficiary.status,
      createdAt: beneficiary.createdAt.toISOString(),
      updatedAt: beneficiary.updatedAt.toISOString(),
    };
  },

  toListResponse({
    data,
    meta,
  }: Page<Beneficiary>): BeneficiaryListResponseDto {
    return {
      data: data.map((beneficiary) =>
        BeneficiaryMapper.toResponse(beneficiary),
      ),
      pagination: {
        page: meta.page,
        limit: meta.limit,
        total: meta.total,
        totalPages: meta.totalPages,
      },
    };
  },

  /** Counts come from the lists, so they always agree with them. */
  toImportResponse(result: BeneficiaryImport): BeneficiaryImportResponseDto {
    return {
      totalRows: result.totalRows,
      validRows: result.validRows,
      importedRows: result.imported.length,
      rejectedRows: result.rejected.length,
      imported: result.imported.map(({ row, beneficiary }) => ({
        row,
        id: beneficiary.id,
      })),
      rejected: result.rejected,
    };
  },

  /** Every row the review does not reject would be registered. */
  toImportReviewResponse(
    review: BeneficiaryImportReview,
  ): BeneficiaryImportValidationDto {
    return {
      totalRows: review.totalRows,
      validRows: review.totalRows - review.rejected.length,
      rejectedRows: review.rejected.length,
      rejected: review.rejected,
    };
  },
};
