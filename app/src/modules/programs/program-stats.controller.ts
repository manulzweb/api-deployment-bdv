import { Controller, Get, Query } from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser, type AuthUser } from '../../common/decorators/index.js';
import type { ProgramKpisQueryDto } from './dto/program-query.dto.js';
import type { ProgramKpisDto } from './dto/program-response.dto.js';
import { ProgramsService } from './programs.service.js';
import { programKpisQuerySchema } from './schemas/program-query.schema.js';
import { programKpisSchema } from './schemas/program-response.schema.js';

/**
 * Totals of the programs, as a resource of its own: under /programs the
 * name would read as a program id.
 */
@ApiTags('Programs')
@ApiBearerAuth()
@ApiBadRequestResponse({ description: 'Invalid input data.' })
@Controller('program-stats')
export class ProgramStatsController {
  constructor(private readonly programsService: ProgramsService) {}

  @Get()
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
  getStats(
    @Query({ schema: programKpisQuerySchema }) query: ProgramKpisQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<ProgramKpisDto> {
    return this.programsService.getKpis(query, user);
  }
}
