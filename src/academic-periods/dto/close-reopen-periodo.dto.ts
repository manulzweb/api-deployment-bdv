import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ClosePeriodoDto {
  @ApiPropertyOptional({
    description: 'Motivo opcional del cierre del periodo',
    type: String,
    nullable: true,
    example: 'Cierre ordinario al finalizar ventanas de cortes',
  })
  motivo?: string | null;
}

export class ReopenPeriodoDto {
  @ApiProperty({
    description: 'Motivo obligatorio para reabrir un periodo cerrado',
    example: 'Corrección extraordinaria autorizada por Secretaría',
  })
  motivo: string;
}
