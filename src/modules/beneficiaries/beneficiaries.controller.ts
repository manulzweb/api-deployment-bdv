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
  ApiResponse,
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
import { BeneficiaryMapper } from './mapper/beneficiary.mapper.js';

import { createBeneficiarySchema } from './schemas/create-beneficiary.schema.js';
import { updateBeneficiarySchema } from './schemas/update-beneficiary.schema.js';
import { beneficiaryIdSchema } from './schemas/beneficiary-id.schema.js';
import { beneficiaryQuerySchema } from './schemas/beneficiary-query.schema.js';
import { beneficiaryResponseSchema } from './schemas/beneficiary-response.schema.js';
import { beneficiaryListResponseSchema } from './schemas/beneficiary-list-response.schema.js';
import { updateBeneficiaryStatusSchema } from './schemas/update-beneficiary-status.schema.js';

import {
  beneficiaryValidationErrorSchema,
  beneficiaryNotImplementedErrorSchema,
} from './schemas/beneficiary-error.schema.js';

import type { CreateBeneficiaryDto } from './dto/create-beneficiary.dto.js';
import type { UpdateBeneficiaryDto } from './dto/update-beneficiary.dto.js';
import type { BeneficiaryIdDto } from './dto/beneficiary-id.dto.js';
import type { BeneficiaryQueryDto } from './dto/beneficiary-query.dto.js';
import type { UpdateBeneficiaryStatusDto } from './dto/update-beneficiary-status.dto.js';
import type { BeneficiaryResponseDto } from './dto/beneficiary-response.dto.js';
import type { BeneficiaryListResponseDto } from './dto/beneficiary-list-response.dto.js';

@ApiTags('Beneficiaries')
@ApiBearerAuth()
@Controller('beneficiaries')
@RequirePermission(Permission.STUDENTS_MANAGE)
@ApiBadRequestResponse({
  description: 'Invalid beneficiary data.',
  standardSchema: beneficiaryValidationErrorSchema,
})
@ApiResponse({
  status: 501,
  description: 'Beneficiary persistence is not implemented yet.',
  standardSchema: beneficiaryNotImplementedErrorSchema,
})
@ApiNotFoundResponse({
  description:
    'The beneficiary, IES or program does not exist or is outside the user scope.',
})
export class BeneficiariesController {
  constructor(private readonly beneficiariesService: BeneficiariesService) {}

  @Post()
  @ApiOperation({
    summary: 'Register a beneficiary',
    description:
      'Validates beneficiary data. Persistence is pending implementation.',
  })
  @ApiCreatedResponse({
    description: 'Planned beneficiary registration response.',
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
      await this.beneficiariesService.create(dto, user),
    );
  }

  @Get()
  @ApiOperation({
    summary: 'List beneficiaries',
    description:
      'Validates filtering and pagination parameters. Persistence is pending.',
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
    description: 'Planned paginated beneficiary response.',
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

  @Get(':id')
  @ApiOperation({
    summary: 'Get a beneficiary by ID',
    description: 'Persistence is pending implementation.',
  })
  @ApiParam({
    name: 'id',
    type: String,
  })
  @ApiOkResponse({
    description: 'Planned beneficiary detail response.',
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

  @Patch(':id')
  @ApiOperation({
    summary: 'Update a beneficiary',
    description:
      'At least one editable field must be provided. Persistence is pending.',
  })
  @ApiParam({
    name: 'id',
    type: String,
  })
  @ApiOkResponse({
    description: 'Planned beneficiary update response.',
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
      await this.beneficiariesService.update(id, dto, user),
    );
  }

  @Patch(':id/status')
  @ApiOperation({
    summary: 'Update beneficiary status',
    description: 'Validates status change data. Persistence is pending.',
  })
  @ApiParam({
    name: 'id',
    type: String,
  })
  @ApiOkResponse({
    description: 'Planned beneficiary status response.',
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
      await this.beneficiariesService.updateStatus(id, dto, user),
    );
  }
}
