import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  CurrentUser,
  RequirePermission,
  type AuthUser,
} from '../../common/decorators/index.js';
import { Permission } from '../../common/enums/index.js';
import { identifierSchema } from '../../common/schemas/text.schema.js';
import type {
  CreateSelfReportFormDto,
  SelfReportFormQueryDto,
} from './dto/self-report-form.dto.js';
import type {
  SelfReportFormPageResponseDto,
  SelfReportFormResponseDto,
} from './dto/self-report-response.dto.js';
import { SelfReportFormMapper } from './mapper/self-report-form.mapper.js';
import {
  createSelfReportFormSchema,
  selfReportFormQuerySchema,
} from './schemas/self-report-form.schema.js';
import {
  selfReportFormPageResponseSchema,
  selfReportFormResponseSchema,
} from './schemas/self-report-response.schema.js';
import { SelfReportFormsService } from './services/self-report-forms.service.js';

/**
 * Versions of the questionnaire. A version is never edited: enabling other
 * questions saves a new version, so each report keeps the one it answered.
 */
@ApiTags('Self-report configuration')
@ApiBearerAuth()
@Controller('self-report-forms')
export class SelfReportFormsController {
  constructor(private readonly forms: SelfReportFormsService) {}

  @Get()
  @RequirePermission(Permission.SELF_REPORT_CONFIGURE)
  @ApiOperation({
    summary: 'List the form versions',
    description:
      'Newest first. `active=true` gives the current version, the one students answer.',
  })
  @ApiOkResponse({
    description: 'One page of form versions.',
    standardSchema: selfReportFormPageResponseSchema,
  })
  @ApiBadRequestResponse({ description: 'Invalid filters.' })
  async findAll(
    @Query({ schema: selfReportFormQuerySchema }) query: SelfReportFormQueryDto,
  ): Promise<SelfReportFormPageResponseDto> {
    return SelfReportFormMapper.toFormPageResponse(
      await this.forms.findForms(query),
    );
  }

  @Get(':id')
  @RequirePermission(Permission.SELF_REPORT_CONFIGURE)
  @ApiOperation({
    summary: 'Get a form version',
    description:
      'Its questions in order, with their options and scores, its trend bands and whether its scoring is complete.',
  })
  @ApiOkResponse({
    description: 'Form version.',
    standardSchema: selfReportFormResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'The version does not exist.' })
  async findOne(
    @Param('id', { schema: identifierSchema }) id: string,
  ): Promise<SelfReportFormResponseDto> {
    return SelfReportFormMapper.toFormResponse(await this.forms.findForm(id));
  }

  @Post()
  @RequirePermission(Permission.SELF_REPORT_CONFIGURE)
  @ApiOperation({
    summary: 'Enable questions of the bank as a new form version',
    description:
      'Any subset of the bank, at least one question. The questions keep the order and `required` of the bank. A conditional question needs the question it depends on. The new version becomes the only active one; earlier versions and their reports are kept. Optional `scoring`: the points of the options (those left out keep the score of the bank) and the trend bands, lowest minimum first. It must cover every option of the scored questions enabled. Without it, the scores of the bank and the bands of the previous version are kept; a version without complete scoring cannot be answered. Recorded in the audit log.',
  })
  @ApiCreatedResponse({
    description: 'Form version created.',
    standardSchema: selfReportFormResponseSchema,
  })
  @ApiBadRequestResponse({
    description:
      'Unknown or repeated questions or options, a conditional question without its parent, or an incomplete scoring.',
  })
  @ApiConflictResponse({
    description: 'Another version was saved at the same time.',
  })
  async create(
    @Body({ schema: createSelfReportFormSchema }) dto: CreateSelfReportFormDto,
    @CurrentUser() user: AuthUser,
  ): Promise<SelfReportFormResponseDto> {
    return SelfReportFormMapper.toFormResponse(
      await this.forms.createForm(dto, user),
    );
  }
}
