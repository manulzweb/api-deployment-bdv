import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../common/decorators/index.js';
import { BeneficiariesService } from './beneficiaries.service.js';
import {
  DuplicateDocumentNumberException,
  EmailInUseException,
  IesNotReadyException,
  InactiveProgramException,
  SemesterOutOfRangeException,
} from './beneficiary.errors.js';
import type {
  Beneficiary,
  BeneficiaryImport,
  ImportFile,
} from './beneficiaries.types.js';
import type { ImportRejectionDto } from './dto/beneficiary-import-response.dto.js';
import type { CreateBeneficiaryDto } from './dto/create-beneficiary.dto.js';
import {
  validateWorksheet,
  type ImportValidation,
} from './import/beneficiary-import.validator.js';
import { IMPORT_LIMITS } from './import/import-template.js';
import { WorkbookFormatError } from './import/workbook-format.error.js';
import { readFirstWorksheet } from './import/xlsx-reader.js';
import { importRejectionReasonSchema } from './schemas/beneficiary-import-response.schema.js';

const XLSX_EXTENSION = /\.xlsx$/i;
const { ALREADY_REGISTERED, EMAIL_IN_USE, INVALID_ROW, NOT_FOUND } =
  importRejectionReasonSchema.enum;

/**
 * Bulk import of beneficiaries (HU-06). Each valid row is registered through
 * {@link BeneficiariesService.create}, so it follows the same scope, IES,
 * program, duplicate and audit rules as a single registration, in its own
 * transaction: a rejected row does not undo the others. A duplicate document,
 * a missing or unavailable IES or program, or a semester beyond the program
 * duration rejects the row; an infrastructure failure stops the import.
 * Rows registered before that stay registered (functional design, section 13).
 */
@Injectable()
export class BeneficiaryImportService {
  constructor(private readonly beneficiaries: BeneficiariesService) {}

  async importWorkbook(
    file: ImportFile,
    user: AuthUser,
  ): Promise<BeneficiaryImport> {
    const validation = parseWorkbook(file);
    const imported: BeneficiaryImport['imported'] = [];
    const rejected = [...validation.rejectedRows];

    for (const { row, data } of validation.validRows) {
      const outcome = await this.register(row, data, user);
      if ('beneficiary' in outcome) imported.push(outcome);
      else rejected.push(outcome);
    }

    return {
      totalRows: validation.totalRows,
      validRows: validation.validRows.length,
      imported,
      rejected: rejected.sort((a, b) => a.row - b.row),
    };
  }

  /** Reviews the workbook and current registration rules without writing data. */
  async validateWorkbook(file: ImportFile, user: AuthUser) {
    const validation = parseWorkbook(file);
    const rejected = [...validation.rejectedRows];
    const emails = new Set<string>();

    for (const { row, data } of validation.validRows) {
      const email = data.email.toLowerCase();
      if (emails.has(email)) {
        rejected.push({
          row,
          reason: 'DUPLICATE_IN_FILE',
          errors: [
            { field: 'email', message: 'Email is repeated in this workbook.' },
          ],
        });
        continue;
      }
      try {
        await this.beneficiaries.validateRegistration(data, user);
        emails.add(email);
      } catch (error) {
        const rejection = toRejection(row, error);
        if (!rejection) throw error;
        rejected.push(rejection);
      }
    }

    return {
      totalRows: validation.totalRows,
      validRows: validation.totalRows - rejected.length,
      rejectedRows: rejected.length,
      rejected: rejected.sort((a, b) => a.row - b.row),
    };
  }

  private async register(
    row: number,
    data: CreateBeneficiaryDto,
    user: AuthUser,
  ): Promise<{ row: number; beneficiary: Beneficiary } | ImportRejectionDto> {
    try {
      return { row, beneficiary: await this.beneficiaries.create(data, user) };
    } catch (error) {
      const rejection = toRejection(row, error);
      if (!rejection) throw error;
      return rejection;
    }
  }
}

/** Checks the extension and the workbook; a bad file answers 400. */
function parseWorkbook({ content, fileName }: ImportFile): ImportValidation {
  if (!XLSX_EXTENSION.test(fileName)) {
    throw new BadRequestException('Only .xlsx workbooks are accepted.');
  }
  try {
    return validateWorksheet(readFirstWorksheet(content, IMPORT_LIMITS));
  } catch (error) {
    if (error instanceof WorkbookFormatError) {
      throw new BadRequestException(error.message);
    }
    throw error;
  }
}

/**
 * Business answers become a rejected row; infrastructure failures return null
 * and stop the import. The report keeps its existing reason codes: an
 * unavailable IES or program is NOT_FOUND, and a semester the template cannot
 * place in the program is INVALID_ROW.
 */
function toRejection(row: number, error: unknown): ImportRejectionDto | null {
  if (error instanceof EmailInUseException) {
    return {
      row,
      reason: EMAIL_IN_USE,
      errors: [{ field: 'email', message: error.message }],
    };
  }
  if (error instanceof DuplicateDocumentNumberException) {
    return {
      row,
      reason: ALREADY_REGISTERED,
      errors: [{ field: 'documentNumber', message: error.message }],
    };
  }
  if (error instanceof SemesterOutOfRangeException) {
    return {
      row,
      reason: INVALID_ROW,
      errors: [{ field: 'currentSemester', message: error.message }],
    };
  }
  if (
    error instanceof NotFoundException ||
    error instanceof InactiveProgramException ||
    error instanceof IesNotReadyException
  ) {
    return {
      row,
      reason: NOT_FOUND,
      errors: [{ field: null, message: error.message }],
    };
  }
  return null;
}
