import { ApiPropertyOptional } from '@nestjs/swagger';
import { DateWindowDto } from './create-periodo.dto.js';

export class UpdatePeriodoDto {
  @ApiPropertyOptional({
    description: 'Código único del periodo académico',
    example: '2027-01',
  })
  codigo?: string;

  @ApiPropertyOptional({
    description: 'Fecha de inicio del periodo académico (ISO 8601)',
    type: String,
    format: 'date-time',
    example: '2027-01-20T00:00:00.000Z',
  })
  fechaInicio?: string | Date;

  @ApiPropertyOptional({
    description: 'Fecha de finalización del periodo académico (ISO 8601)',
    type: String,
    format: 'date-time',
    example: '2027-06-30T23:59:59.000Z',
  })
  fechaFin?: string | Date;

  @ApiPropertyOptional({
    description: 'Ventanas habilitadas para carga de cortes académicos',
    type: [DateWindowDto],
  })
  ventanasCargaCortes?: DateWindowDto[];

  @ApiPropertyOptional({
    description: 'Ventanas habilitadas para autorreportes de estudiantes',
    type: [DateWindowDto],
  })
  ventanasAutorreportes?: DateWindowDto[];

  @ApiPropertyOptional({
    description:
      'Fecha límite ordinaria de cierre de carga de notas del periodo',
    type: String,
    format: 'date-time',
    example: '2027-06-28T23:59:59.000Z',
  })
  fechaCierre?: string | Date;

  @ApiPropertyOptional({
    description: 'Motivo opcional del cambio para registro en bitácora',
    type: String,
    nullable: true,
    example: 'Ajuste de calendario académico distrital',
  })
  motivo?: string | null;
}
