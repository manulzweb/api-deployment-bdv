import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { RequirePermission } from '../../common/decorators/index.js';
import type { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';
import { Permission } from '../../common/enums/index.js';
import { paginationSchema } from '../../common/schemas/pagination.schema.js';
import { identifierSchema } from '../../common/schemas/text.schema.js';
import type {
  SelfReportQuestionPageResponseDto,
  SelfReportQuestionResponseDto,
} from './dto/self-report-response.dto.js';
import { SelfReportFormMapper } from './mapper/self-report-form.mapper.js';
import {
  selfReportQuestionPageResponseSchema,
  selfReportQuestionResponseSchema,
} from './schemas/self-report-response.schema.js';
import { SelfReportFormsService } from './services/self-report-forms.service.js';

/** The bank of preset questions the administrator chooses from (read only). */
@ApiTags('Self-report configuration')
@ApiBearerAuth()
@Controller('self-report-questions')
export class SelfReportQuestionsController {
  constructor(private readonly forms: SelfReportFormsService) {}

  @Get()
  @RequirePermission(Permission.SELF_REPORT_CONFIGURE)
  @ApiOperation({
    summary: 'List the question bank',
    description:
      'The preset questions in display order, each with its response type, options and their scores (null until a scoring is approved).',
  })
  @ApiOkResponse({
    description: 'One page of the question bank.',
    standardSchema: selfReportQuestionPageResponseSchema,
  })
  @ApiBadRequestResponse({ description: 'Invalid pagination.' })
  async findAll(
    @Query({ schema: paginationSchema }) query: PaginationQueryDto,
  ): Promise<SelfReportQuestionPageResponseDto> {
    return SelfReportFormMapper.toQuestionPageResponse(
      await this.forms.findQuestions(query),
    );
  }

  @Get(':id')
  @RequirePermission(Permission.SELF_REPORT_CONFIGURE)
  @ApiOperation({
    summary: 'Get a question of the bank',
    description:
      'Its response type, whether it is required and scored, its condition and its options with their scores.',
  })
  @ApiOkResponse({
    description: 'Question of the bank.',
    standardSchema: selfReportQuestionResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'The question does not exist.' })
  async findOne(
    @Param('id', { schema: identifierSchema }) id: string,
  ): Promise<SelfReportQuestionResponseDto> {
    return SelfReportFormMapper.toQuestionResponse(
      await this.forms.findQuestion(id),
    );
  }
}
