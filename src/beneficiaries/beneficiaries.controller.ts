import {
  Body,
  Controller,
  Post,
  UsePipes,
  StandardSchemaValidationPipe,
} from '@nestjs/common';

import {
  ApiTags,
  ApiOperation,
  ApiBadRequestResponse,
  ApiResponse,
  ApiCreatedResponse,
} from '@nestjs/swagger';

import { beneficiaryResponseSchema } from './schemas/beneficiary-response.schema.js';

import { BeneficiariesService } from './beneficiaries.service.js';

import { createBeneficiarySchema } from './schemas/create-beneficiary.schema.js';

import type { CreateBeneficiaryDto } from './dto/create-beneficiary.dto.js';

import {
  beneficiaryValidationErrorSchema,
  beneficiaryNotImplementedErrorSchema,
} from './schemas/beneficiary-error.schema.js';

@ApiTags('Beneficiaries')
@Controller('beneficiaries')
@UsePipes(new StandardSchemaValidationPipe())
export class BeneficiariesController {
  constructor(private readonly beneficiariesService: BeneficiariesService) {}

  @Post()
  @ApiOperation({
    summary: 'Register a beneficiary',
    description:
      'Validates and registers a beneficiary in the Beca de tu Vida program.',
  })
  @ApiBadRequestResponse({
    description: 'Invalid beneficiary data.',
    standardSchema: beneficiaryValidationErrorSchema,
  })
  @ApiResponse({
    status: 501,
    description: 'Beneficiary persistence is not implemented yet.',
    standardSchema: beneficiaryNotImplementedErrorSchema,
  })
  @ApiCreatedResponse({
    description: 'Beneficiary successfully registered. Planned response.',
    standardSchema: beneficiaryResponseSchema,
  })
  create(
    @Body({ schema: createBeneficiarySchema })
    dto: CreateBeneficiaryDto,
  ) {
    return this.beneficiariesService.create(dto);
  }
}
