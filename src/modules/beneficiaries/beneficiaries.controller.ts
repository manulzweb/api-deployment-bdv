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
  ApiCreatedResponse,
  ApiOkResponse,
  ApiResponse,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { COHORT_YEAR_RANGE } from './schemas/cohort-year.schema.js';

import { Permission } from '../../common/enums/index.js';
import { RequirePermission } from '../../common/decorators/index.js';
import { BeneficiariesService } from './beneficiaries.service.js';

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
  create(
    @Body({ schema: createBeneficiarySchema })
    dto: CreateBeneficiaryDto,
  ) {
    return this.beneficiariesService.create(dto);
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
  findAll(
    @Query({ schema: beneficiaryQuerySchema })
    query: BeneficiaryQueryDto,
  ) {
    return this.beneficiariesService.findAll(query);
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
  findOne(
    @Param('id', { schema: beneficiaryIdSchema })
    id: BeneficiaryIdDto,
  ) {
    return this.beneficiariesService.findOne(id);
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
  update(
    @Param('id', { schema: beneficiaryIdSchema })
    id: BeneficiaryIdDto,

    @Body({ schema: updateBeneficiarySchema })
    dto: UpdateBeneficiaryDto,
  ) {
    return this.beneficiariesService.update(id, dto);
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
  updateStatus(
    @Param('id', { schema: beneficiaryIdSchema })
    id: BeneficiaryIdDto,

    @Body({ schema: updateBeneficiaryStatusSchema })
    dto: UpdateBeneficiaryStatusDto,
  ) {
    return this.beneficiariesService.updateStatus(id, dto);
  }
}
