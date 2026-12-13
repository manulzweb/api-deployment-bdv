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
  ApiResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  CurrentUser,
  RequirePermission,
  type AuthUser,
} from '../../common/decorators/index.js';
import { Permission } from '../../common/enums/index.js';
import { BeneficiaryImportService } from './beneficiary-import.service.js';
import type { BeneficiaryImportResponseDto } from './dto/beneficiary-import-response.dto.js';
import { IMPORT_LIMITS } from './import/import-template.js';
import { BeneficiaryMapper } from './mapper/beneficiary.mapper.js';
import {
  beneficiaryNotImplementedErrorSchema,
  forbiddenErrorSchema,
  httpErrorSchema,
  unauthorizedErrorSchema,
} from './schemas/beneficiary-error.schema.js';
import { beneficiaryImportResponseSchema } from './schemas/beneficiary-import-response.schema.js';

/** The part of a multer upload the import needs (memory storage). */
interface UploadedWorkbook {
  buffer: Buffer;
  originalname: string;
}

/** Form field that carries the workbook. */
const IMPORT_FILE_FIELD = 'file';

/**
 * Bulk import of beneficiaries: PROPOSED CONTRACT, pending team and frontend
 * approval. `BeneficiariesModule` does not register this controller, so the
 * route is not served nor published in the OpenAPI document; the e2e tests
 * mount it on their own. Publishing it means adding it to the module's
 * `controllers`.
 */
@ApiTags('Beneficiaries')
@ApiBearerAuth()
@Controller('beneficiaries')
@RequirePermission(Permission.STUDENTS_MANAGE)
export class BeneficiaryImportController {
  constructor(
    private readonly beneficiaryImportService: BeneficiaryImportService,
  ) {}

  @Post('import')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    // Kept in memory and never written to disk; one file, no other fields.
    FileInterceptor(IMPORT_FILE_FIELD, {
      limits: { fileSize: IMPORT_LIMITS.maxFileBytes, files: 1, fields: 0 },
    }),
  )
  @ApiOperation({
    summary: 'Import beneficiaries from an XLSX workbook (proposed contract)',
    description:
      'PROPOSED CONTRACT, pending team and frontend approval. Reads the first worksheet of an XLSX file (at most 2 MiB and 1000 data rows; row 1 holds the template headers). Each valid row is registered with the same rules as a single registration; the report separates the rows validated from the rows actually imported. Any other failure, such as 501 while persistence is pending, stops the import; rows registered before it stay registered.',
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
  @ApiResponse({
    status: 501,
    description:
      'Beneficiary persistence or program lookup is not implemented yet.',
    standardSchema: beneficiaryNotImplementedErrorSchema,
  })
  async importWorkbook(
    @UploadedFile() file: UploadedWorkbook | undefined,
    @CurrentUser() user: AuthUser,
  ): Promise<BeneficiaryImportResponseDto> {
    if (!file) {
      throw new BadRequestException(
        `An XLSX file is required in the "${IMPORT_FILE_FIELD}" field.`,
      );
    }
    const result = await this.beneficiaryImportService.importWorkbook(
      { content: file.buffer, fileName: file.originalname },
      user,
    );
    return BeneficiaryMapper.toImportResponse(result);
  }
}
