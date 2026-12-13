import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../common/decorators/index.js';
import { BeneficiariesService } from './beneficiaries.service.js';
import { DuplicateDocumentNumberException } from './beneficiary.errors.js';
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
const { ALREADY_REGISTERED, NOT_FOUND } = importRejectionReasonSchema.enum;

/**
 * Bulk import of beneficiaries (HU-06, proposed contract). Each valid row is
 * registered through {@link BeneficiariesService.create}, so it follows the
 * same scope, IES, program, duplicate and audit rules as a single
 * registration, in its own transaction: a rejected row does not undo the
 * others. Only a duplicate document (409) or a missing or out-of-scope IES
 * or program (404) rejects a row; anything else, such as 501 while
 * persistence is pending, another conflict or a database failure, stops the
 * import and reaches the client unchanged. Rows registered before that stay
 * registered (see the partial failure decision in the HU-06 document).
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
 * Only the two expected business answers become a rejected row: a document
 * already registered and a missing or out-of-scope IES or program. Any other
 * error, including other conflicts, returns null and stops the import.
 */
function toRejection(row: number, error: unknown): ImportRejectionDto | null {
  if (error instanceof DuplicateDocumentNumberException) {
    return {
      row,
      reason: ALREADY_REGISTERED,
      errors: [{ field: 'documentNumber', message: error.message }],
    };
  }
  if (error instanceof NotFoundException) {
    return {
      row,
      reason: NOT_FOUND,
      errors: [{ field: null, message: error.message }],
    };
  }
  return null;
}
