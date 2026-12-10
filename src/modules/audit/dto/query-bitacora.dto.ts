import { Type } from 'class-transformer';
import {
  IsEnum,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { AccionAuditoria } from '../../../generated/prisma/enums.js';
import { PaginationDto } from './pagination.dto.js';

export class QueryBitacoraDto extends PaginationDto {
  @IsOptional()
  @IsUUID()
  usuarioId?: string;

  @IsOptional()
  @IsUUID()
  iesId?: string;

  @IsOptional()
  @IsEnum(AccionAuditoria)
  accion?: AccionAuditoria;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  entidad?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  entidadId?: string;

  @IsOptional()
  @IsUUID()
  estudianteId?: string;

  @IsOptional()
  @Type(() => String)
  @IsISO8601()
  fechaDesde?: string;

  @IsOptional()
  @Type(() => String)
  @IsISO8601()
  fechaHasta?: string;
}
