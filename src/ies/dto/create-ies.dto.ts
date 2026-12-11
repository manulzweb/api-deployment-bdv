import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class IesContactDataDto {
  @ApiPropertyOptional({
    description: 'Nombre de la persona de contacto en la IES',
    example: 'María Gómez',
  })
  nombreContacto?: string;

  @ApiPropertyOptional({
    description: 'Correo institucional de contacto',
    example: 'becas@ies.edu.co',
  })
  correo?: string;

  @ApiPropertyOptional({
    description: 'Teléfono de contacto',
    example: '+57 605 3509509',
  })
  telefono?: string;

  @ApiPropertyOptional({
    description: 'Dirección física de la sede principal',
    example: 'Km 5 Vía Puerto Colombia, Barranquilla',
  })
  direccion?: string;

  @ApiPropertyOptional({
    description: 'Sitio web oficial de la IES',
    example: 'https://www.ies.edu.co',
  })
  sitioWeb?: string;
}

export class CreateIesDto {
  @ApiProperty({
    description: 'Nombre oficial de la Institución de Educación Superior',
    example: 'Universidad del Atlántico',
  })
  nombre: string;

  @ApiProperty({
    description: 'Número de Identificación Tributaria único de la IES',
    example: '890102257-3',
  })
  nit: string;

  @ApiPropertyOptional({
    description: 'Datos de contacto institucionales',
    type: () => IesContactDataDto,
    nullable: true,
  })
  datosContacto?: IesContactDataDto | null;
}
