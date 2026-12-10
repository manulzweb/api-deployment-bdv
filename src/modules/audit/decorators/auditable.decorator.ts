import { SetMetadata } from '@nestjs/common';
import type { AccionAuditoria } from '../../../generated/prisma/enums.js';

export const AUDITABLE_KEY = 'auditable';

export interface AuditableOptions {
  /**
   * Nombre del modelo Prisma (p. ej. 'Usuario', 'Estudiante') o directamente
   * el nombre del delegado ('usuario'). Se usa para leer el valor anterior
   * desde el cliente base antes de ejecutar el handler.
   */
  modeloPrisma: string;
  /** Nombre lógico de la entidad auditada (p. ej. 'Usuario', 'PlanCondonacion'). */
  entidad: string;
  accion: AccionAuditoria;
  /** Si es true, exige body.motivo con al menos 5 caracteres. */
  requiereMotivo?: boolean;
}

/**
 * Marca un handler para que AuditInterceptor registre la operación en Bitacora.
 *
 * Ejemplo:
 *   @Auditable({
 *     modeloPrisma: 'Usuario',
 *     entidad: 'Usuario',
 *     accion: AccionAuditoria.CAMBIO_ESTADO,
 *     requiereMotivo: true,
 *   })
 */
export const Auditable = (options: AuditableOptions): MethodDecorator =>
  SetMetadata(AUDITABLE_KEY, options);
