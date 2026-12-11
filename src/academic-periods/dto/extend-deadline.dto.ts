import { ApiProperty } from '@nestjs/swagger';

export class ExtendDeadlineDto {
  @ApiProperty({
    description:
      'Nueva fecha límite de carga para la IES (debe ser posterior a la fecha límite actual del periodo)',
    type: String,
    format: 'date-time',
    example: '2027-07-10T23:59:59.000Z',
  })
  nuevaFechaLimite: string | Date;

  @ApiProperty({
    description: 'Motivo obligatorio de la ampliación de plazo',
    example: 'Contingencia en plataforma académica de la IES',
  })
  motivo: string;
}
