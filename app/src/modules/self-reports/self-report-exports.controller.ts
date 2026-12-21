// cspell:words Streamable
import { Controller, Get, Header, Query, StreamableFile } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import {
  CurrentUser,
  RequirePermission,
  type AuthUser,
} from '../../common/decorators/index.js';
import { Permission } from '../../common/enums/index.js';
import { XLSX_CONTENT_TYPE } from '../../common/utils/xlsx-writer.js';
import type { SelfReportExportQueryDto } from './dto/self-report-query.dto.js';
import {
  SELF_REPORT_EXPORT_FILE_NAME,
  SelfReportWorkbookMapper,
} from './mapper/self-report-workbook.mapper.js';
import { selfReportExportQuerySchema } from './schemas/self-report-query.schema.js';
import { SelfReportExportService } from './services/self-report-export.service.js';
import { SELF_REPORT_EXPORT_MAX_ROWS } from './services/self-report-query.service.js';

/**
 * The self-report export. It is a resource of its own because a fixed name
 * under /self-reports would read as an id (AGENTS.md, section 5).
 */
@ApiTags('Self-reports')
@ApiBearerAuth()
@Controller('self-report-exports')
export class SelfReportExportsController {
  constructor(private readonly exports: SelfReportExportService) {}

  @Get()
  @RequirePermission(Permission.EXPORT)
  @Header('Content-Type', XLSX_CONTENT_TYPE)
  @Header(
    'Content-Disposition',
    `attachment; filename="${SELF_REPORT_EXPORT_FILE_NAME}"`,
  )
  @ApiOperation({
    summary: 'Download the self-reports as XLSX',
    description: `Every self-report that matches the filters of the list, inside the user scope. SUMMARY (default): date, student, document, trend, university and program. DETAILED (administrator only, otherwise 403): adds the form version and one column per question with the answer. Up to ${SELF_REPORT_EXPORT_MAX_ROWS} rows. Each export is recorded in the audit log.`,
  })
  @ApiProduces(XLSX_CONTENT_TYPE)
  @ApiOkResponse({
    description: 'XLSX workbook with one row per self-report.',
    schema: { type: 'string', format: 'binary' },
  })
  @ApiBadRequestResponse({
    description: 'Invalid filters, or more rows than one export may hold.',
  })
  async export(
    @Query({ schema: selfReportExportQuerySchema })
    query: SelfReportExportQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<StreamableFile> {
    return new StreamableFile(
      SelfReportWorkbookMapper.toWorkbook(
        await this.exports.export(query, user),
        [
          'Filtros',
          query.documentNumber && 'Documento ' + query.documentNumber,
          query.dateFrom &&
            'Desde ' +
              query.dateFrom.toLocaleDateString('es-CO', {
                timeZone: 'America/Bogota',
              }),
          query.dateTo &&
            'Hasta ' +
              query.dateTo.toLocaleDateString('es-CO', {
                timeZone: 'America/Bogota',
              }),
          query.iesId && 'IES ' + query.iesId,
          query.programId && 'Programa ' + query.programId,
        ]
          .filter(Boolean)
          .join(' · '),
      ),
    );
  }
}
