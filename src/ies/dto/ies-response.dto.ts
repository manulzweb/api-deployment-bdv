import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IES_ESTADOS, type IesEstado } from '../ies.types.js';
import { IesContactDataDto } from './create-ies.dto.js';

export class IesResponseDto {
  @ApiProperty({ example: 'f3e7b9a4-4f6c-4a47-9f28-8b2f5c02b8e1' })
  id: string;

  @ApiProperty({ example: 'Universidad del Atlántico' })
  nombre: string;

  @ApiProperty({ example: '890102257-3' })
  nit: string;

  @ApiPropertyOptional({
    type: () => IesContactDataDto,
    nullable: true,
  })
  datosContacto: IesContactDataDto | null;

  @ApiProperty({
    enum: Object.values(IES_ESTADOS),
    example: IES_ESTADOS.BORRADOR,
  })
  estado: IesEstado;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt: Date;
}
