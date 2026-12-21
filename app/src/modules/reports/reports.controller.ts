// cspell:words Streamable
import {
  Controller,
  Header,
  Get,
  Post,
  Body,
  Param,
  Query,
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
  ApiNotFoundResponse,
  ApiBadRequestResponse,
} from '@nestjs/swagger';
import {
  RequirePermission,
  CurrentUser,
  type AuthUser,
} from '../../common/decorators/index.js';
import { Permission } from '../../common/enums/index.js';
import { identifierSchema } from '../../common/schemas/text.schema.js';
import { pageResponseSchema } from '../../common/schemas/page.schema.js';
import { XLSX_CONTENT_TYPE } from '../../common/utils/xlsx-writer.js';
import { ReportsService } from './reports.service.js';
import {
  listSchema,
  requestSchema,
  exportSchema,
  type RequestFilters,
  type ExportQuery,
} from './reports.schema.js';
@ApiTags('Reports')
@ApiBearerAuth()
@ApiBadRequestResponse({ description: 'Invalid filters.' })
@ApiNotFoundResponse({ description: 'Report or reference outside your scope.' })
@Controller('report-exports')
export class ReportsController {
  constructor(private readonly service: ReportsService) {}
  @Post()
  @RequirePermission(Permission.EXPORT)
  @ApiOperation({
    summary: 'Queue a scoped institutional report',
    description:
      'Queues a report with the given filters, inside the user scope. The file is generated in the background and the requester gets an email when it is ready. Only one export per user can be pending or running.',
  })
  @ApiCreatedResponse({ standardSchema: exportSchema })
  @ApiConflictResponse({ description: 'A report is pending.' })
  create(
    @Body({ schema: requestSchema }) filters: RequestFilters,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.create(filters, user);
  }
  @Get()
  @RequirePermission(Permission.EXPORT)
  @ApiOperation({
    summary: 'List your reports',
    description: 'Exports requested by the signed-in user, newest first.',
  })
  @ApiOkResponse({ standardSchema: pageResponseSchema(exportSchema) })
  list(
    @Query({ schema: listSchema }) q: ExportQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.list(q, user);
  }
  @Get(':id')
  @RequirePermission(Permission.EXPORT)
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({
    summary: 'Read a report status',
    description:
      'Status of one export of the signed-in user. Exports of other users respond 404.',
  })
  @ApiOkResponse({ standardSchema: exportSchema })
  get(
    @Param('id', { schema: identifierSchema }) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.get(id, user);
  }
  @Get(':id/file')
  @RequirePermission(Permission.EXPORT)
  @Header('Cache-Control', 'private, no-store')
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({
    summary: 'Download your completed report within 24 hours',
    description:
      'The XLSX file of a ready export of the signed-in user. A pending, failed or expired export responds 409.',
  })
  @ApiProduces(XLSX_CONTENT_TYPE)
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  @ApiConflictResponse({ description: 'Pending, expired or failed report.' })
  async file(
    @Param('id', { schema: identifierSchema }) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    const { bytes, name } = await this.service.file(id, user);
    return new StreamableFile(bytes, {
      type: XLSX_CONTENT_TYPE,
      disposition: 'attachment; filename="' + name + '"',
    });
  }
}
