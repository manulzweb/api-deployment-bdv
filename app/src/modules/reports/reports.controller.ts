// cspell:words Streamable
import {
  Controller,
  Header,
  Get,
  Post,
  Body,
  Param,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiParam,
  ApiProduces,
  ApiConflictResponse,
  ApiGoneResponse,
  ApiNotFoundResponse,
  ApiBadRequestResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import {
  RequirePermission,
  CurrentUser,
  type AuthUser,
} from '../../common/decorators/index.js';
import { Permission } from '../../common/enums/index.js';
import { identifierSchema } from '../../common/schemas/text.schema.js';
import { pageResponseSchema } from '../../common/schemas/page.schema.js';
import { XLSX_CONTENT_TYPE } from '../../common/utils/xlsx-writer.js';
import { REPORT_FILE_TTL_HOURS } from '../../config/report-exports.js';
import type { ReportExportQueryDto } from './dto/report-export-query.dto.js';
import type { ReportExportRequestDto } from './dto/report-export-request.dto.js';
import type { ReportExportResponseDto } from './dto/report-export-response.dto.js';
import { ReportExportMapper } from './mapper/report-export.mapper.js';
import {
  reportExportQuerySchema,
  reportExportRequestSchema,
  reportExportResponseSchema,
} from './schemas/report-export.schema.js';
import { ReportExportQueryService } from './services/report-export-query.service.js';
import { ReportExportRequestService } from './services/report-export-request.service.js';

import { ConsolidatedRead } from '../../common/decorators/consolidated-read.decorator.js';
/** Institutional report exports, generated in the background (BDV-020). */
@ApiTags('Reports')
@ApiBearerAuth()
@ApiBadRequestResponse({ description: 'Invalid filters.' })
@ApiNotFoundResponse({ description: 'Report or reference outside your scope.' })
@Controller('report-exports')
export class ReportsController {
  constructor(
    private readonly requests: ReportExportRequestService,
    private readonly queries: ReportExportQueryService,
  ) {}

  @ConsolidatedRead()
  @Post()
  @RequirePermission(Permission.EXPORT)
  @ApiOperation({
    summary: 'Queue a scoped institutional report',
    description:
      'Queues a report with the given filters, inside the user scope. The file is generated in the background and the requester gets an email when it is ready. Only one export per user can be pending or running.',
  })
  @ApiCreatedResponse({ standardSchema: reportExportResponseSchema })
  @ApiConflictResponse({ description: 'A report is pending.' })
  async create(
    @Body({ schema: reportExportRequestSchema })
    filters: ReportExportRequestDto,
    @CurrentUser() user: AuthUser,
  ): Promise<ReportExportResponseDto> {
    return ReportExportMapper.toResponse(
      await this.requests.create(filters, user),
    );
  }

  @Get()
  @RequirePermission(Permission.EXPORT)
  @ApiOperation({
    summary: 'List your reports',
    description: 'Exports requested by the signed-in user, newest first.',
  })
  @ApiOkResponse({
    standardSchema: pageResponseSchema(reportExportResponseSchema),
  })
  async list(
    @Query({ schema: reportExportQuerySchema }) query: ReportExportQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    const page = await this.queries.list(query, user);
    return {
      ...page,
      data: page.data.map((item) => ReportExportMapper.toResponse(item)),
    };
  }

  @Get(':id')
  @RequirePermission(Permission.EXPORT)
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({
    summary: 'Read a report status',
    description:
      'Status of one export of the signed-in user. Exports of other users respond 404.',
  })
  @ApiOkResponse({ standardSchema: reportExportResponseSchema })
  async get(
    @Param('id', { schema: identifierSchema }) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<ReportExportResponseDto> {
    return ReportExportMapper.toResponse(await this.queries.get(id, user));
  }

  @Get(':id/file')
  @RequirePermission(Permission.EXPORT)
  @Header('Cache-Control', 'private, no-store')
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({
    summary: `Download your completed report within ${REPORT_FILE_TTL_HOURS} hours`,
    description:
      'The XLSX file of a ready export of the signed-in user. The file is deleted from the server as soon as the response finishes, so it can be downloaded once: an interrupted download can be repeated until the file expires. A pending, failed or expired export responds 409; one already downloaded responds 410.',
  })
  @ApiProduces(XLSX_CONTENT_TYPE)
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  @ApiConflictResponse({ description: 'Pending, expired or failed report.' })
  @ApiGoneResponse({ description: 'The report was already downloaded.' })
  async file(
    @Param('id', { schema: identifierSchema }) id: string,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const download = await this.queries.download(id, user);
    // 'finish' fires only when the whole response was handed over; a cut
    // connection ends with 'close' alone and keeps the file.
    response.once('finish', () => void this.queries.delivered(id));
    return new StreamableFile(download.stream, {
      type: XLSX_CONTENT_TYPE,
      disposition: `attachment; filename="${ReportExportMapper.fileName(download.export)}"`,
    });
  }
}
