import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  PERIODO_ESTADOS,
  type PeriodoEstado,
} from '../academic-periods.types.js';

export class ListPeriodosQueryDto {
  @ApiPropertyOptional({
    description: 'Filtrar periodos por estado',
    enum: Object.values(PERIODO_ESTADOS),
  })
  estado?: PeriodoEstado;

  @ApiPropertyOptional({
    description: 'Búsqueda parcial por código de periodo',
    example: '2027',
  })
  search?: string;
}
