import { ApiPropertyOptional } from '@nestjs/swagger';
import { IES_ESTADOS, type IesEstado } from '../ies.types.js';

export class ListIesQueryDto {
  @ApiPropertyOptional({
    description: 'Filtrar IES por estado',
    enum: Object.values(IES_ESTADOS),
  })
  estado?: IesEstado;

  @ApiPropertyOptional({
    description: 'Búsqueda parcial por nombre o NIT',
    example: 'Atlántico',
  })
  search?: string;
}
