import { ConsolidatedRead } from '../../common/decorators/consolidated-read.decorator.js';
import {
  ImportIdempotencyService,
  type ImportCheckpoint,
} from './services/import-idempotency.service.js';
import { z } from 'zod';
import { Get, StreamableFile, Headers } from '@nestjs/common';
import { XLSX_CONTENT_TYPE } from '../../common/utils/xlsx-writer.js';
import { template } from './import/spanish-template.js';
// cspell:words originalname
import {
  BadRequestException,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiPayloadTooLargeResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
  ApiHeader,
  ApiUnprocessableEntityResponse,
  ApiConflictResponse,
} from '@nestjs/swagger';
import {
  CurrentUser,
  RequirePermission,
  type AuthUser,
} from '../../common/decorators/index.js';
import { Permission } from '../../common/enums/index.js';
import { ConcurrencyLimitInterceptor } from '../../common/interceptors/concurrency-limit.interceptor.js';
import { BeneficiaryImportService } from './beneficiary-import.service.js';
import type {
  BeneficiaryImportResponseDto,
  BeneficiaryImportValidationDto,
} from './dto/beneficiary-import-response.dto.js';
import { IMPORT_LIMITS, IMPORT_UPLOADS } from './import/import-template.js';
import { BeneficiaryMapper } from './mapper/beneficiary.mapper.js';
import {
  forbiddenErrorSchema,
  httpErrorSchema,
  unauthorizedErrorSchema,
} from './schemas/beneficiary-error.schema.js';
import {
  beneficiaryImportResponseSchema,
  beneficiaryImportValidationSchema,
} from './schemas/beneficiary-import-response.schema.js';

/** The part of a multer upload the import needs (memory storage). */
interface UploadedWorkbook {
  buffer: Buffer;
  originalname: string;
}

/** Form field that carries the workbook. */
const IMPORT_FILE_FIELD = 'file';

/** One set of permits for both routes: a review costs as much as an import. */
const importUploads = new ConcurrencyLimitInterceptor(IMPORT_UPLOADS);

/** 429 of both routes, documented once. */
const TooManyUploads = () =>
  ApiTooManyRequestsResponse({
    description: `${IMPORT_UPLOADS.capacity} reviews or imports are already running on this server instance; nothing was read. Retry after the seconds in Retry-After.`,
    headers: {
      'Retry-After': {
        description: 'Seconds to wait before retrying.',
        schema: { type: 'integer', example: IMPORT_UPLOADS.retryAfterSeconds },
      },
    },
    standardSchema: httpErrorSchema,
  });

/** Bulk import of beneficiaries (functional design, section 13). */
const idempotencyKeySchema = z.uuid().optional();

@ApiTags('Beneficiaries')
@ApiBearerAuth()
@ConsolidatedRead('record')
@Controller('beneficiaries')
@RequirePermission(Permission.STUDENTS_MANAGE)
export class BeneficiaryImportController {
  constructor(
    private readonly beneficiaryImportService: BeneficiaryImportService,
    private readonly idempotency: ImportIdempotencyService,
  ) {}

  @Get('import/template')
  @ApiOperation({
    summary: 'Download the beneficiary import template',
    description:
      'Download the Spanish beneficiary template with IES tax ID and program name. Legacy English headers and IDs remain supported.',
  })
  @ApiOkResponse({
    content: {
      [XLSX_CONTENT_TYPE]: { schema: { type: 'string', format: 'binary' } },
    },
  })
  downloadTemplate() {
    return new StreamableFile(template(), {
      type: XLSX_CONTENT_TYPE,
      disposition: 'attachment; filename="beneficiarios.xlsx"',
    });
  }

  /** Checks the workbook without storing any beneficiaries. */
  @Post('import/validate')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    // Before multer: a rejected upload is never read.
    importUploads,
    FileInterceptor(IMPORT_FILE_FIELD, {
      limits: { fileSize: IMPORT_LIMITS.maxFileBytes, files: 1, fields: 0 },
    }),
  )
  @ApiOperation({
    summary: 'Review an XLSX workbook without importing it',
    description:
      'Checks every row of the workbook with the same template and registration rules as the import, and reports the rows it would reject. Nothing is stored: no beneficiaries, accounts or audit entries. The data can change before the import, so the import checks every row again.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: [IMPORT_FILE_FIELD],
      properties: {
        [IMPORT_FILE_FIELD]: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiOkResponse({
    description: 'Review: rows that would be imported and rejected rows.',
    standardSchema: beneficiaryImportValidationSchema,
  })
  @ApiBadRequestResponse({
    description:
      'Missing file, not an .xlsx workbook, or a workbook that breaks the template or its limits. `message` is a single string.',
    standardSchema: httpErrorSchema,
  })
  @ApiUnauthorizedResponse({
    description: 'Missing or invalid session.',
    standardSchema: unauthorizedErrorSchema,
  })
  @ApiForbiddenResponse({
    description: 'The role lacks students:manage.',
    standardSchema: forbiddenErrorSchema,
  })
  @ApiPayloadTooLargeResponse({
    description: 'The file exceeds 2 MiB.',
    standardSchema: httpErrorSchema,
  })
  @TooManyUploads()
  async validateWorkbook(
    @UploadedFile() file: UploadedWorkbook | undefined,
    @CurrentUser() user: AuthUser,
  ): Promise<BeneficiaryImportValidationDto> {
    if (!file) {
      throw new BadRequestException(
        `An XLSX file is required in the "${IMPORT_FILE_FIELD}" field.`,
      );
    }
    const review = await this.beneficiaryImportService.validateWorkbook(
      { content: file.buffer, fileName: file.originalname },
      user,
    );
    return BeneficiaryMapper.toImportReviewResponse(review);
  }

  @Post('import')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    importUploads,
    // Kept in memory and never written to disk; one file, no other fields.
    FileInterceptor(IMPORT_FILE_FIELD, {
      limits: { fileSize: IMPORT_LIMITS.maxFileBytes, files: 1, fields: 0 },
    }),
  )
  @ApiOperation({
    summary: 'Import beneficiaries from an XLSX workbook',
    description:
      'Reads the first worksheet of an XLSX file (at most 2 MiB and 1000 data rows; row 1 holds the template headers). Each valid row is registered with the same rules as a single registration; the report separates the rows validated from the rows actually imported. Rejection reasons include EMAIL_IN_USE when an account already uses the email. Business rejections are reported per row; infrastructure failures stop the import, and rows registered before them stay registered.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: [IMPORT_FILE_FIELD],
      properties: {
        [IMPORT_FILE_FIELD]: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiOkResponse({
    description: 'Import report: imported rows and rejected rows with reasons.',
    standardSchema: beneficiaryImportResponseSchema,
  })
  @ApiBadRequestResponse({
    description:
      'Missing file, not an .xlsx workbook, or a workbook that breaks the template or its limits. `message` is a single string.',
    standardSchema: httpErrorSchema,
  })
  @ApiUnauthorizedResponse({
    description: 'Missing or invalid session.',
    standardSchema: unauthorizedErrorSchema,
  })
  @ApiForbiddenResponse({
    description: 'The role lacks students:manage.',
    standardSchema: forbiddenErrorSchema,
  })
  @ApiPayloadTooLargeResponse({
    description: 'The file exceeds 2 MiB.',
    standardSchema: httpErrorSchema,
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    description:
      'UUID created once per import and repeated on its retries. A repeated key answers the first result without importing again.',
  })
  @ApiConflictResponse({ description: 'That key is still being processed.' })
  @ApiUnprocessableEntityResponse({
    description: 'That key was used with a different file.',
  })
  @TooManyUploads()
  async importWorkbook(
    @UploadedFile() file: UploadedWorkbook | undefined,
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') header?: string,
  ): Promise<BeneficiaryImportResponseDto> {
    if (!file) {
      throw new BadRequestException(
        `An XLSX file is required in the "${IMPORT_FILE_FIELD}" field.`,
      );
    }
    const key = idempotencyKeySchema.safeParse(header);
    if (!key.success) {
      throw new BadRequestException('Idempotency-Key must be a UUID.');
    }
    const upload = { content: file.buffer, fileName: file.originalname };
    const execute = async (checkpoint?: ImportCheckpoint) =>
      BeneficiaryMapper.toImportResponse(
        await this.beneficiaryImportService.importWorkbook(
          upload,
          user,
          checkpoint,
        ),
      );
    if (!key.data) return execute();
    return this.idempotency.run(
      { key: key.data, user, content: upload.content },
      execute,
    );
  }
}
