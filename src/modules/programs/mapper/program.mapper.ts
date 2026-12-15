import type { Page } from '../../../common/dto/page.js';
import type {
  ProgramPageDto,
  ProgramResponseDto,
} from '../dto/program-response.dto.js';
import type { ProgramWithStats } from '../programs.types.js';

/** Maps program entities to response DTOs. */
export const ProgramMapper = {
  toResponse(program: ProgramWithStats): ProgramResponseDto {
    return {
      id: program.id,
      iesId: program.iesId,
      ies: { id: program.ies.id, name: program.ies.name },
      name: program.name,
      durationSemesters: program.durationSemesters,
      schedule: program.schedule,
      active: program.active,
      beneficiaryCount: program.beneficiaryCount,
      createdAt: program.createdAt.toISOString(),
      updatedAt: program.updatedAt.toISOString(),
    };
  },

  toPage({ data, meta }: Page<ProgramWithStats>): ProgramPageDto {
    return {
      data: data.map((program) => ProgramMapper.toResponse(program)),
      meta,
    };
  },
};
