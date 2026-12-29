import { Throttle } from '@nestjs/throttler';
// cspell:words originalname nosniff streamable
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiConsumes,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiPayloadTooLargeResponse,
  ApiProduces,
  ApiQuery,
  ApiTooManyRequestsResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  CurrentUser,
  RequirePermission,
  type AuthUser,
} from '../../common/decorators/index.js';
import { Permission } from '../../common/enums/index.js';
import { ConcurrencyLimitInterceptor } from '../../common/interceptors/concurrency-limit.interceptor.js';
import {
  EVIDENCE_UPLOADS,
  MAX_UPLOAD_FILE_BYTES,
  FILE_REQUESTS_PER_MINUTE,
} from '../../config/file-storage.js';
import type { EvidenceQueryDto } from './dto/evidence-query.dto.js';
import type {
  EvidenceListResponseDto,
  EvidenceResponseDto,
} from './dto/evidence-response.dto.js';
import type { UploadEvidenceDto } from './dto/upload-evidence.dto.js';
import { EvidencesService } from './evidences.service.js';
import { EvidenceMapper } from './mapper/evidence.mapper.js';
import {
  ALLOWED_EVIDENCE_EXTENSIONS,
  EVIDENCE_DOWNLOAD_MIME_TYPES,
} from './rules/evidence-file.js';
import {
  evidenceBeneficiaryIdSchema,
  evidenceIdSchema,
} from './schemas/evidence-params.schema.js';
import { evidenceQuerySchema } from './schemas/evidence-query.schema.js';
import {
  evidenceListResponseSchema,
  evidenceResponseSchema,
} from './schemas/evidence-response.schema.js';
import { reviewEvidenceSchema } from './schemas/review-evidence.schema.js';
import { uploadEvidenceSchema } from './schemas/upload-evidence.schema.js';
import type { ReviewEvidenceDto } from './dto/review-evidence.dto.js';

import { ConsolidatedRead } from '../../common/decorators/consolidated-read.decorator.js';
/** The part of a multer upload the service needs (memory storage). */
interface UploadedEvidence {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
}

/** Form field that carries the file. */
const EVIDENCE_FILE_FIELD = 'file';

/** Text fields of the form besides the file (see uploadEvidenceSchema). */
const EVIDENCE_FORM_FIELDS = 7;

const ALLOWED_FILES = ALLOWED_EVIDENCE_EXTENSIONS.map((ext) => `.${ext}`).join(
  ', ',
);
const MAX_UPLOAD_MIB = MAX_UPLOAD_FILE_BYTES / (1024 * 1024);

/**
 * Uploads in progress on this instance, across every user: the per-account
 * throttle does not stop many accounts from filling the memory at once.
 */
const evidenceUploads = new ConcurrencyLimitInterceptor(EVIDENCE_UPLOADS);

/** Who may read evidences: whoever uploads them and whoever approves plans. */
const READ_PERMISSIONS: [Permission, ...Permission[]] = [
  Permission.EVIDENCE_UPLOAD,
  Permission.PLAN_APPROVE,
];

/**
 * Evidence files of a beneficiary. The files are stored on the server and
 * only reach the client through these routes: there is no listing of the
 * storage, ids are random and anything outside the user's scope answers 404.
 */
@Throttle({ default: { limit: FILE_REQUESTS_PER_MINUTE, ttl: 60_000 } })
@ApiTags('Evidences')
@ApiBearerAuth()
@ConsolidatedRead('record')
@Controller('beneficiaries/:beneficiaryId/evidences')
@ApiParam({ name: 'beneficiaryId', type: String })
@ApiNotFoundResponse({
  description:
    'The beneficiary, period or evidence does not exist or is outside the user scope.',
})
export class EvidencesController {
  constructor(private readonly evidencesService: EvidencesService) {}

  @Patch(':evidenceId/review')
  // Whoever approves plans (Administrator and Supervisor) reviews evidences.
  @RequirePermission(Permission.PLAN_APPROVE)
  @ApiOperation({
    summary: 'Review an evidence',
    description:
      'Accepts or rejects a PENDING evidence. The comment is required to reject and optional to accept.',
  })
  @ApiOkResponse({ standardSchema: evidenceResponseSchema })
  async review(
    @Param('beneficiaryId', { schema: evidenceBeneficiaryIdSchema })
    beneficiaryId: string,
    @Param('evidenceId', { schema: evidenceIdSchema }) evidenceId: string,
    @Body({ schema: reviewEvidenceSchema }) body: ReviewEvidenceDto,
    @CurrentUser() user: AuthUser,
  ): Promise<EvidenceResponseDto> {
    return EvidenceMapper.toResponse(
      await this.evidencesService.review(
        beneficiaryId,
        evidenceId,
        body.status,
        body.comment ?? null,
        user,
      ),
    );
  }

  @Post()
  @RequirePermission(Permission.EVIDENCE_UPLOAD)
  @UseInterceptors(
    // Before multer: an upload over the limit is never read.
    evidenceUploads,
    // Kept in memory until it is checked; one file and the form fields only.
    FileInterceptor(EVIDENCE_FILE_FIELD, {
      limits: {
        fileSize: MAX_UPLOAD_FILE_BYTES,
        files: 1,
        fields: EVIDENCE_FORM_FIELDS,
      },
    }),
  )
  @ApiOperation({
    summary: 'Upload an evidence file',
    description: `Stores a file of a beneficiary in the folder of its IES. Allowed files: ${ALLOWED_FILES}, at most ${MAX_UPLOAD_MIB} MiB. The extension, the declared content type and the content itself must agree; PDF or Office files with active content (scripts, macros, embedded objects or files, external references, DDE) or that cannot be inspected are refused. A plan, interview or tracking record must be of the same beneficiary and period. A new version (\`previousEvidenceId\`) replaces the latest version of the same evidence and keeps the previous ones.`,
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: [EVIDENCE_FILE_FIELD, 'periodId', 'evidenceType'],
      properties: {
        [EVIDENCE_FILE_FIELD]: { type: 'string', format: 'binary' },
        planId: { type: 'string' },
        interviewId: { type: 'string' },
        trackingRecordId: { type: 'string' },
        previousEvidenceId: { type: 'string', format: 'uuid' },
        periodId: { type: 'string' },
        evidenceType: { type: 'string', maxLength: 100 },
        description: { type: 'string', maxLength: 1000 },
      },
    },
  })
  @ApiCreatedResponse({
    description: 'The stored evidence.',
    standardSchema: evidenceResponseSchema,
  })
  @ApiBadRequestResponse({
    description:
      'Missing file, an extension that is not allowed, a content type or content that does not match the extension, or active content.',
  })
  @ApiConflictResponse({
    description:
      'The plan does not accept evidences in its status (only DRAFT, REJECTED, RETURNED, CORRECTED, APPROVED and IN_PROGRESS do; a STUDENT cannot in REJECTED or CORRECTED), the beneficiary is condoned (cause CONDONATION), or the previous evidence already has a newer version.',
  })
  @ApiTooManyRequestsResponse({
    description: `${EVIDENCE_UPLOADS.capacity} uploads are already being checked on this server instance, or the account sent more than ${FILE_REQUESTS_PER_MINUTE} requests in a minute; nothing was read. Retry after the seconds in Retry-After.`,
    headers: {
      'Retry-After': {
        description: 'Seconds to wait before retrying.',
        schema: { type: 'integer' },
      },
    },
  })
  @ApiPayloadTooLargeResponse({
    description: `The file exceeds ${MAX_UPLOAD_MIB} MiB.`,
  })
  async upload(
    @Param('beneficiaryId', { schema: evidenceBeneficiaryIdSchema })
    beneficiaryId: string,
    @Body({ schema: uploadEvidenceSchema }) dto: UploadEvidenceDto,
    @UploadedFile() file: UploadedEvidence | undefined,
    @CurrentUser() user: AuthUser,
  ): Promise<EvidenceResponseDto> {
    if (!file) {
      throw new BadRequestException(
        `A file is required in the "${EVIDENCE_FILE_FIELD}" field.`,
      );
    }
    const evidence = await this.evidencesService.upload(
      {
        beneficiaryId,
        dto,
        file: {
          originalName: file.originalname,
          mimeType: file.mimetype,
          content: file.buffer,
        },
      },
      user,
    );
    return EvidenceMapper.toResponse(evidence);
  }

  @ConsolidatedRead('record')
  @Get()
  @RequirePermission(...READ_PERMISSIONS)
  @ApiOperation({
    summary: 'List the evidences of a beneficiary',
    description: 'The newest first, one page at a time.',
  })
  @ApiQuery({ name: 'periodId', required: false, type: String })
  @ApiQuery({
    name: 'page',
    required: false,
    schema: { type: 'integer', minimum: 1, default: 1 },
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
  })
  @ApiOkResponse({
    description: 'One page of evidences.',
    standardSchema: evidenceListResponseSchema,
  })
  async findAll(
    @Param('beneficiaryId', { schema: evidenceBeneficiaryIdSchema })
    beneficiaryId: string,
    @Query({ schema: evidenceQuerySchema }) query: EvidenceQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<EvidenceListResponseDto> {
    return EvidenceMapper.toListResponse(
      await this.evidencesService.findAll(beneficiaryId, query, user),
    );
  }

  @ConsolidatedRead('record')
  @Get(':evidenceId')
  @RequirePermission(...READ_PERMISSIONS)
  @ApiOperation({
    summary: 'Get the data of an evidence',
    description:
      'Returns the evidence without its content; the file is under `/file`.',
  })
  @ApiParam({ name: 'evidenceId', type: String, format: 'uuid' })
  @ApiOkResponse({
    description: 'The evidence, without its content.',
    standardSchema: evidenceResponseSchema,
  })
  async findOne(
    @Param('beneficiaryId', { schema: evidenceBeneficiaryIdSchema })
    beneficiaryId: string,
    @Param('evidenceId', { schema: evidenceIdSchema }) evidenceId: string,
    @CurrentUser() user: AuthUser,
  ): Promise<EvidenceResponseDto> {
    return EvidenceMapper.toResponse(
      await this.evidencesService.findOne(beneficiaryId, evidenceId, user),
    );
  }

  @ConsolidatedRead('record')
  @Get(':evidenceId/file')
  @RequirePermission(...READ_PERMISSIONS)
  // The file is never cached, never sniffed and never run as a page.
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Content-Security-Policy', "default-src 'none'; sandbox")
  @ApiOperation({
    summary: 'Download the file of an evidence',
    description:
      'Streams the stored file as an attachment named `evidence-<id>.<extension>`.',
  })
  @ApiParam({ name: 'evidenceId', type: String, format: 'uuid' })
  @ApiProduces(...EVIDENCE_DOWNLOAD_MIME_TYPES)
  @ApiOkResponse({
    description: 'The content of the file.',
    schema: { type: 'string', format: 'binary' },
  })
  async download(
    @Param('beneficiaryId', { schema: evidenceBeneficiaryIdSchema })
    beneficiaryId: string,
    @Param('evidenceId', { schema: evidenceIdSchema }) evidenceId: string,
    @CurrentUser() user: AuthUser,
  ): Promise<StreamableFile> {
    const download = await this.evidencesService.download(
      beneficiaryId,
      evidenceId,
      user,
    );
    return new StreamableFile(download.content, {
      type: download.mimeType,
      disposition: `attachment; filename="${download.fileName}"`,
      length: download.evidence.sizeBytes,
    });
  }
}
