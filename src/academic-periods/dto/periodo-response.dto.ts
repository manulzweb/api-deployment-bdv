import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  PERIODO_ESTADOS,
  type PeriodoEstado,
} from '../academic-periods.types.js';
import { DateWindowDto } from './create-periodo.dto.js';

export class PeriodoResponseDto {
  @ApiProperty({ example: 'a7c8b2c4-5d2e-4f7c-9b1c-823e72a4f1b0' })
  id: string;

  @ApiProperty({ example: '2027-01' })
  codigo: string;

  @ApiProperty({ type: String, format: 'date-time' })
  fechaInicio: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  fechaFin: Date;

  @ApiProperty({ type: [DateWindowDto] })
  ventanasCargaCortes: DateWindowDto[];

  @ApiProperty({ type: [DateWindowDto] })
  ventanasAutorreportes: DateWindowDto[];

  @ApiProperty({ type: String, format: 'date-time' })
  fechaCierre: Date;

  @ApiProperty({
    enum: Object.values(PERIODO_ESTADOS),
    example: PERIODO_ESTADOS.PROGRAMADO,
  })
  estado: PeriodoEstado;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt: Date;
}

export class PeriodoIesConfigResponseDto {
  @ApiProperty({ example: 'f2a8c2d1-901c-4c3e-8d17-3f8107e3c82b' })
  id: string;

  @ApiProperty({ example: 'a7c8b2c4-5d2e-4f7c-9b1c-823e72a4f1b0' })
  periodoId: string;

  @ApiProperty({ example: 'f3e7b9a4-4f6c-4a47-9f28-8b2f5c02b8e1' })
  iesId: string;

  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  fechaLimiteExtendida: Date | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  motivoAmpliacion: string | null;

  @ApiProperty({ example: false })
  cerrado: boolean;

  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  fechaCierreIes: Date | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  motivoCierre: string | null;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt: Date;
}
