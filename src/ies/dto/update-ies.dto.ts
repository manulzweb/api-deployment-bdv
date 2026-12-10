import { ApiPropertyOptional } from '@nestjs/swagger';
import { IES_ESTADOS, type IesEstado } from '../ies.types.js';
import { IesContactDataDto } from './create-ies.dto.js';

export class UpdateIesDto {
  @ApiPropertyOptional({
    description: 'Nuevo nombre de la IES',
    example: 'Universidad del Norte',
  })
  nombre?: string;

  @ApiPropertyOptional({
    description: 'Nuevo NIT único de la IES',
    example: '890101681-9',
  })
  nit?: string;

  @ApiPropertyOptional({
    description: 'Datos de contacto actualizados (null para limpiar)',
    type: () => IesContactDataDto,
    nullable: true,
  })
  datosContacto?: IesContactDataDto | null;

  @ApiPropertyOptional({
    description:
      'Estado de la IES (pasar a ACTIVA requiere al menos un modelo PUBLICADO)',
    enum: Object.values(IES_ESTADOS),
    example: IES_ESTADOS.ACTIVA,
  })
  estado?: IesEstado;

  @ApiPropertyOptional({
    description: 'Motivo opcional del cambio para registro en bitácora',
    example: 'Actualización de correo de coordinación académica',
    type: String,
    nullable: true,
  })
  motivo?: string | null;
}
