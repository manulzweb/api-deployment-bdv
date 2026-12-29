import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';

import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { COHORT_YEAR_RANGE } from './schemas/cohort-year.schema.js';

import { Permission } from '../../common/enums/index.js';
import {
  CurrentUser,
  RequirePermission,
  type AuthUser,
} from '../../common/decorators/index.js';
import { BeneficiariesService } from './beneficiaries.service.js';
import { BeneficiaryRegistrationService } from './services/beneficiary-registration.service.js';
import { BeneficiaryStatusService } from './services/beneficiary-status.service.js';
import { BeneficiaryUpdateService } from './services/beneficiary-update.service.js';
import { BeneficiaryMapper } from './mapper/beneficiary.mapper.js';

import { createBeneficiarySchema } from './schemas/create-beneficiary.schema.js';
import { updateBeneficiarySchema } from './schemas/update-beneficiary.schema.js';
import { beneficiaryIdSchema } from './schemas/beneficiary-id.schema.js';
import { beneficiaryQuerySchema } from './schemas/beneficiary-query.schema.js';
import { beneficiaryResponseSchema } from './schemas/beneficiary-response.schema.js';
import { beneficiaryListResponseSchema } from './schemas/beneficiary-list-response.schema.js';
import { updateBeneficiaryStatusSchema } from './schemas/update-beneficiary-status.schema.js';

import { beneficiaryValidationErrorSchema } from './schemas/beneficiary-error.schema.js';

import type { CreateBeneficiaryDto } from './dto/create-beneficiary.dto.js';
import type { UpdateBeneficiaryDto } from './dto/update-beneficiary.dto.js';
import type { BeneficiaryIdDto } from './dto/beneficiary-id.dto.js';
import type { BeneficiaryQueryDto } from './dto/beneficiary-query.dto.js';
import type { UpdateBeneficiaryStatusDto } from './dto/update-beneficiary-status.dto.js';
import type { BeneficiaryResponseDto } from './dto/beneficiary-response.dto.js';
import type { BeneficiaryListResponseDto } from './dto/beneficiary-list-response.dto.js';

import { ConsolidatedRead } from '../../common/decorators/consolidated-read.decorator.js';
@ApiTags('Beneficiaries')
@ApiBearerAuth()
@ConsolidatedRead('record')
@Controller('beneficiaries')
@ApiBadRequestResponse({
  description: 'Invalid beneficiary data.',
  standardSchema: beneficiaryValidationErrorSchema,
})
@ApiNotFoundResponse({
  description:
    'The beneficiary, IES or program does not exist or is outside the user scope.',
})
export class BeneficiariesController {
  constructor(
    private readonly beneficiariesService: BeneficiariesService,
    private readonly registration: BeneficiaryRegistrationService,
    private readonly updates: BeneficiaryUpdateService,
    private readonly statuses: BeneficiaryStatusService,
  ) {}

  @RequirePermission(Permission.STUDENTS_MANAGE)
  @Post()
  @ApiOperation({
    summary: 'Register a beneficiary',
    description: 'Registers an ACTIVE beneficiary in its IES.',
  })
  @ApiCreatedResponse({
    description: 'The registered beneficiary.',
    standardSchema: beneficiaryResponseSchema,
  })
  @ApiConflictResponse({
    description: 'The document number is already registered in any IES.',
  })
  async create(
    @Body({ schema: createBeneficiarySchema })
    dto: CreateBeneficiaryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<BeneficiaryResponseDto> {
    return BeneficiaryMapper.toResponse(
      await this.registration.create(dto, user),
    );
  }

  @RequirePermission(Permission.STUDENTS_VIEW)
  @ConsolidatedRead()
  @Get()
  @ApiOperation({
    summary: 'List beneficiaries',
    description:
      "Lists the beneficiaries of the user's scope, one page at a time.",
  })
  @ApiQuery({
    name: 'search',
    required: false,
    type: String,
  })
  @ApiQuery({
    name: 'iesId',
    required: false,
    type: String,
  })
  @ApiQuery({
    name: 'programId',
    required: false,
    type: String,
  })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: beneficiaryResponseSchema.shape.status.options,
  })
  @ApiQuery({
    name: 'cohortYear',
    required: false,
    schema: {
      type: 'integer',
      minimum: COHORT_YEAR_RANGE.min,
      maximum: COHORT_YEAR_RANGE.max,
    },
  })
  @ApiQuery({
    name: 'sex',
    required: false,
    enum: ['FEMALE', 'MALE', 'OTHER', 'NOT_REPORTED'],
  })
  @ApiQuery({
    name: 'page',
    required: false,
    schema: {
      type: 'integer',
      minimum: 1,
      maximum: 100000,
      default: 1,
    },
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    schema: {
      type: 'integer',
      minimum: 1,
      maximum: 100,
      default: 20,
    },
  })
  @ApiOkResponse({
    description: 'Paginated beneficiary response.',
    standardSchema: beneficiaryListResponseSchema,
  })
  async findAll(
    @Query({ schema: beneficiaryQuerySchema })
    query: BeneficiaryQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<BeneficiaryListResponseDto> {
    return BeneficiaryMapper.toListResponse(
      await this.beneficiariesService.findAll(query, user),
    );
  }

  @RequirePermission(Permission.STUDENTS_VIEW)
  @ConsolidatedRead('record')
  @Get(':id')
  @ApiOperation({
    summary: 'Get a beneficiary by ID',
    description: "Returns a beneficiary of the user's scope by id.",
  })
  @ApiParam({
    name: 'id',
    type: String,
  })
  @ApiOkResponse({
    description: 'The beneficiary detail.',
    standardSchema: beneficiaryResponseSchema,
  })
  async findOne(
    @Param('id', { schema: beneficiaryIdSchema })
    id: BeneficiaryIdDto,
    @CurrentUser() user: AuthUser,
  ): Promise<BeneficiaryResponseDto> {
    return BeneficiaryMapper.toResponse(
      await this.beneficiariesService.findOne(id, user),
    );
  }

  @RequirePermission(Permission.STUDENTS_MANAGE)
  @Patch(':id')
  @ApiOperation({
    summary: 'Update a beneficiary',
    description:
      'Program and semester corrections require an administrator, a reason and a valid program of the same institution.',
  })
  @ApiParam({
    name: 'id',
    type: String,
  })
  @ApiOkResponse({
    description: 'The updated beneficiary.',
    standardSchema: beneficiaryResponseSchema,
  })
  async update(
    @Param('id', { schema: beneficiaryIdSchema })
    id: BeneficiaryIdDto,

    @Body({ schema: updateBeneficiarySchema })
    dto: UpdateBeneficiaryDto,

    @CurrentUser() user: AuthUser,
  ): Promise<BeneficiaryResponseDto> {
    return BeneficiaryMapper.toResponse(
      await this.updates.update(id, dto, user),
    );
  }

  @RequirePermission(Permission.STUDENTS_MANAGE, Permission.BENEFIT_REVERSE)
  @Patch(':id/status')
  @ApiOperation({
    summary: 'Update beneficiary status',
    description:
      'Records a status change with its cause (every status but ACTIVE requires one). Only administrators record a benefit loss (WITHDRAWN with BENEFIT_LOSS) or a graduation outside the promotion; only administrators and supervisors reverse a benefit loss to SUSPENDED (SUSPENSION), and supervisors cannot make other changes. A voluntary withdrawal (WITHDRAWAL) and GRADUATED are final; CONDONATION is set only by closing the condonation plan.',
  })
  @ApiParam({
    name: 'id',
    type: String,
  })
  @ApiOkResponse({
    description: 'The beneficiary with its new status.',
    standardSchema: beneficiaryResponseSchema,
  })
  @ApiConflictResponse({
    description:
      'The status transition is not allowed (functional design, section 5.1).',
  })
  async updateStatus(
    @Param('id', { schema: beneficiaryIdSchema })
    id: BeneficiaryIdDto,

    @Body({ schema: updateBeneficiaryStatusSchema })
    dto: UpdateBeneficiaryStatusDto,

    @CurrentUser() user: AuthUser,
  ): Promise<BeneficiaryResponseDto> {
    return BeneficiaryMapper.toResponse(
      await this.statuses.updateStatus(id, dto, user),
    );
  }
}
