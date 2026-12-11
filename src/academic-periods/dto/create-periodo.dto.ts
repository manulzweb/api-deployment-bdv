import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class DateWindowDto {
  @ApiPropertyOptional({
    description: 'Nombre descriptivo de la ventana',
    example: 'Primer corte',
  })
  nombre?: string;

  @ApiPropertyOptional({
    description: 'Número de orden del corte cuando aplica',
    example: 1,
  })
  corteOrden?: number;

  @ApiProperty({
    description: 'Fecha de inicio de la ventana (ISO 8601)',
    type: String,
    format: 'date-time',
    example: '2027-02-15T00:00:00.000Z',
  })
  fechaInicio: string | Date;

  @ApiProperty({
    description: 'Fecha límite de la ventana (ISO 8601)',
    type: String,
    format: 'date-time',
    example: '2027-03-15T23:59:59.000Z',
  })
  fechaFin: string | Date;
}

export class CreatePeriodoDto {
  @ApiProperty({
    description: 'Código único del periodo académico',
    example: '2027-01',
  })
  codigo: string;

  @ApiProperty({
    description: 'Fecha de inicio del periodo académico (ISO 8601)',
    type: String,
    format: 'date-time',
    example: '2027-01-15T00:00:00.000Z',
  })
  fechaInicio: string | Date;

  @ApiProperty({
    description: 'Fecha de finalización del periodo académico (ISO 8601)',
    type: String,
    format: 'date-time',
    example: '2027-06-30T23:59:59.000Z',
  })
  fechaFin: string | Date;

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

  @ApiProperty({
    description:
      'Fecha límite ordinaria de cierre de carga de notas del periodo',
    type: String,
    format: 'date-time',
    example: '2027-06-25T23:59:59.000Z',
  })
  fechaCierre: string | Date;
}
