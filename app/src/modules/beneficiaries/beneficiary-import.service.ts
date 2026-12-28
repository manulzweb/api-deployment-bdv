import type { ImportCheckpoint } from './services/import-idempotency.service.js';
import { IesService } from '../ies/ies.service.js';
import { ProgramsService } from '../programs/programs.service.js';
import { normalized } from './import/spanish-template.js';
import type { Page } from '../../common/dto/page.js';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../common/decorators/index.js';
import { BeneficiariesService } from './beneficiaries.service.js';
import { BeneficiaryRegistrationService } from './services/beneficiary-registration.service.js';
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
  BeneficiaryImportReview,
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
 * {@link BeneficiaryRegistrationService.create}, so it follows the same scope, IES,
 * program, duplicate and audit rules as a single registration, in its own
 * transaction: a rejected row does not undo the others. A duplicate document,
 * a missing or unavailable IES or program, or a semester beyond the program
 * duration rejects the row; an infrastructure failure stops the import.
 * Rows registered before that stay registered (functional design, section 13).
 */
@Injectable()
export class BeneficiaryImportService {
  constructor(
    private readonly beneficiaries: BeneficiariesService,
    private readonly registration: BeneficiaryRegistrationService,
    private readonly institutions: IesService,
    private readonly programs: ProgramsService,
  ) {}

  async importWorkbook(
    file: ImportFile,
    user: AuthUser,
    checkpoint?: ImportCheckpoint,
  ): Promise<BeneficiaryImport> {
    const validation = await this.review(file, user);
    const imported: BeneficiaryImport['imported'] = [];
    const rejected = validation.rejectedRows.filter(
      ({ row }) => !checkpoint?.done[String(row)],
    );

    for (const { row, data } of validation.validRows) {
      const earlier = checkpoint?.done[String(row)];
      if (earlier) {
        const beneficiary = await this.beneficiaries.findOne(earlier, user);
        imported.push({ row, beneficiary });
        continue;
      }
      const outcome = await this.register(row, data, user);
      if ('beneficiary' in outcome) imported.push(outcome);
      else rejected.push(outcome);
      await checkpoint?.record(
        row,
        'beneficiary' in outcome ? outcome.beneficiary.id : null,
      );
    }

    return {
      totalRows: validation.totalRows,
      validRows: validation.validRows.length,
      imported,
      rejected: rejected.sort((a, b) => a.row - b.row),
    };
  }

  /** Reviews the workbook and current registration rules without writing data. */
  async validateWorkbook(
    file: ImportFile,
    user: AuthUser,
  ): Promise<BeneficiaryImportReview> {
    const validation = await this.review(file, user);
    const rejected = [...validation.rejectedRows];

    for (const { row, data } of validation.validRows) {
      try {
        await this.registration.validateRegistration(data, user);
      } catch (error) {
        const rejection = toRejection(row, error);
        if (!rejection) throw error;
        rejected.push(rejection);
      }
    }

    return {
      totalRows: validation.totalRows,
      rejected: rejected.sort((a, b) => a.row - b.row),
    };
  }

  private async review(file: ImportFile, user: AuthUser) {
    const sheet = parseWorkbook(file);
    const headers = new Map<number, string>();
    for (const [index, cell] of sheet.rows[0]?.cells ?? []) {
      if (cell.kind === 'text') headers.set(index, normalized(cell.value));
    }
    const names = [...headers.values()];
    const nit = names.includes('nit de la ies');
    const byName =
      names.includes('nombre del programa') || names.includes('programa');
    const result = validateSheet(sheet);
    if (!nit && !byName) return result;
    const institutions = await pages((page) =>
      this.institutions.findAll({ page, limit: 100 }, user),
    );
    const byInstitution = new Map(
      institutions.map((ies) => [nit ? ies.taxId : ies.id, ies.id]),
    );
    const cache = new Map<string, Map<string, string | null>>();
    const validRows: ImportValidation['validRows'] = [];
    for (const item of result.validRows) {
      const { data, row } = item;
      const iesId = byInstitution.get(data.iesId);
      if (!iesId) {
        result.rejectedRows.push({
          row,
          reason: NOT_FOUND,
          errors: [{ field: 'iesId', message: 'Institution not found.' }],
        });
        continue;
      }
      data.iesId = iesId;
      if (byName) {
        const programs =
          cache.get(iesId) ?? (await this.programNames(iesId, user));
        cache.set(iesId, programs);
        const id = programs.get(normalized(data.programId));
        if (!id) {
          result.rejectedRows.push({
            row,
            reason: id === null ? INVALID_ROW : NOT_FOUND,
            errors: [
              {
                field: 'programId',
                message:
                  'Program name must identify exactly one program in this institution.',
              },
            ],
          });
          continue;
        }
        data.programId = id;
      }
      validRows.push(item);
    }
    return { ...result, validRows };
  }

  /** A null entry marks an ambiguous name, including across catalog pages. */
  private async programNames(iesId: string, user: AuthUser) {
    const programs = await pages((page) =>
      this.programs.findAll({ page, limit: 100, iesId }, user),
    );
    const names = new Map<string, string | null>();
    for (const { id, name } of programs) {
      const key = normalized(name);
      names.set(key, names.has(key) ? null : id);
    }
    return names;
  }

  private async register(
    row: number,
    data: CreateBeneficiaryDto,
    user: AuthUser,
  ): Promise<{ row: number; beneficiary: Beneficiary } | ImportRejectionDto> {
    try {
      return { row, beneficiary: await this.registration.create(data, user) };
    } catch (error) {
      const rejection = toRejection(row, error);
      if (!rejection) throw error;
      return rejection;
    }
  }
}

/** Checks the extension and the workbook; a bad file answers 400. */
function parseWorkbook({ content, fileName }: ImportFile) {
  if (!XLSX_EXTENSION.test(fileName)) {
    throw new BadRequestException('Only .xlsx workbooks are accepted.');
  }
  try {
    return readFirstWorksheet(content, IMPORT_LIMITS);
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

function validateSheet(sheet: ReturnType<typeof readFirstWorksheet>) {
  try {
    return validateWorksheet(sheet);
  } catch (error) {
    if (error instanceof WorkbookFormatError)
      throw new BadRequestException(error.message);
    throw error;
  }
}
async function pages<T>(load: (page: number) => Promise<Page<T>>) {
  const result: T[] = [];
  for (let page = 1; ; page++) {
    const { data, meta } = await load(page);
    result.push(...data);
    if (!meta.hasNext) return result;
  }
}
