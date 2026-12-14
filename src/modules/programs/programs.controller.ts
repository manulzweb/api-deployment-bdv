import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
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
import type { CreateProgramDto } from './dto/create-program.dto.js';
import type {
  ProgramKpisQueryDto,
  ProgramQueryDto,
} from './dto/program-query.dto.js';
import type {
  ProgramKpisDto,
  ProgramPageDto,
  ProgramResponseDto,
} from './dto/program-response.dto.js';
import type { UpdateProgramStatusDto } from './dto/update-program-status.dto.js';
import type { UpdateProgramDto } from './dto/update-program.dto.js';
import { ProgramMapper } from './mapper/program.mapper.js';
import { ProgramsService } from './programs.service.js';
import { createProgramSchema } from './schemas/create-program.schema.js';
import {
  programKpisQuerySchema,
  programQuerySchema,
} from './schemas/program-query.schema.js';
import {
  programKpisSchema,
  programPageSchema,
  programResponseSchema,
} from './schemas/program-response.schema.js';
import { updateProgramStatusSchema } from './schemas/update-program-status.schema.js';
import { updateProgramSchema } from './schemas/update-program.schema.js';

@ApiTags('Programs')
@ApiBearerAuth()
@ApiBadRequestResponse({ description: 'Invalid input data.' })
@Controller('programs')
export class ProgramsController {
  constructor(private readonly programsService: ProgramsService) {}

  @Get()
  @Can.Anyone()
  @ApiOperation({
    summary: 'List programs',
    description:
      'Paginated, with the beneficiaries of each program. An IES_OPERATOR only gets the programs of its IES; a STUDENT gets an empty page. Use `iesId` and `active=true` for the program selector.',
  })
  @ApiOkResponse({
    description: 'Programs within the scope of the user.',
    standardSchema: programPageSchema,
  })
  async findAll(
    @Query({ schema: programQuerySchema }) query: ProgramQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<ProgramPageDto> {
    return ProgramMapper.toPage(
      await this.programsService.findAll(query, user),
    );
  }

  // Declared before `:id` so "kpis" is not read as an id.
  @Get('kpis')
  @Can.Anyone()
  @ApiOperation({
    summary: 'Program totals',
    description:
      'Total, active and inactive programs and their beneficiaries, within the scope of the user.',
  })
  @ApiOkResponse({
    description: 'Totals for the summary cards.',
    standardSchema: programKpisSchema,
  })
  getKpis(
    @Query({ schema: programKpisQuerySchema }) query: ProgramKpisQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<ProgramKpisDto> {
    return this.programsService.getKpis(query, user);
  }

  @Get(':id')
  @Can.Anyone()
  @ApiOperation({
    summary: 'Get a program',
    description:
      'Answers 404 when the program is outside the scope of the user.',
  })
  @ApiOkResponse({
    description: 'Program details.',
    standardSchema: programResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'Program not found.' })
  async findOne(
    @Param('id', { schema: identifierSchema }) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<ProgramResponseDto> {
    return ProgramMapper.toResponse(
      await this.programsService.findOne(id, user),
    );
  }

  @Post()
  @RequirePermission(Permission.IES_CONFIGURE)
  @ApiOperation({
    summary: 'Register a program',
    description:
      'Creates an active program. Name and schedule are unique within the IES.',
  })
  @ApiCreatedResponse({
    description: 'Program created.',
    standardSchema: programResponseSchema,
  })
  @ApiForbiddenResponse({ description: 'Requires the ADMIN role.' })
  @ApiNotFoundResponse({ description: 'IES not found.' })
  @ApiConflictResponse({
    description: 'The IES already has a program with that name and schedule.',
  })
  async create(
    @Body({ schema: createProgramSchema }) dto: CreateProgramDto,
    @CurrentUser() user: AuthUser,
  ): Promise<ProgramResponseDto> {
    return ProgramMapper.toResponse(
      await this.programsService.create(dto, user),
    );
  }

  @Patch(':id')
  @RequirePermission(Permission.IES_CONFIGURE)
  @ApiOperation({
    summary: 'Update a program',
    description:
      'Changes the name, duration or schedule; `reason` goes to the audit log. The IES cannot change.',
  })
  @ApiOkResponse({
    description: 'Program updated.',
    standardSchema: programResponseSchema,
  })
  @ApiForbiddenResponse({ description: 'Requires the ADMIN role.' })
  @ApiNotFoundResponse({ description: 'Program not found.' })
  @ApiConflictResponse({
    description: 'The IES already has a program with that name and schedule.',
  })
  async update(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: updateProgramSchema }) dto: UpdateProgramDto,
    @CurrentUser() user: AuthUser,
  ): Promise<ProgramResponseDto> {
    return ProgramMapper.toResponse(
      await this.programsService.update(id, dto, user),
    );
  }

  @Patch(':id/status')
  @RequirePermission(Permission.IES_CONFIGURE)
  @ApiOperation({
    summary: 'Activate or deactivate a program',
    description:
      'Programs are never deleted: deactivate them instead. `reason` goes to the audit log.',
  })
  @ApiOkResponse({
    description: 'Status changed.',
    standardSchema: programResponseSchema,
  })
  @ApiForbiddenResponse({ description: 'Requires the ADMIN role.' })
  @ApiNotFoundResponse({ description: 'Program not found.' })
  @ApiConflictResponse({ description: 'The program already has that status.' })
  async updateStatus(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: updateProgramStatusSchema }) dto: UpdateProgramStatusDto,
    @CurrentUser() user: AuthUser,
  ): Promise<ProgramResponseDto> {
    return ProgramMapper.toResponse(
      await this.programsService.updateStatus(id, dto, user),
    );
  }
}
