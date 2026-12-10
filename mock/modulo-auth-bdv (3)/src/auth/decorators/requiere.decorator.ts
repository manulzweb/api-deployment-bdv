import { Can } from '@nestjs/authorization';
import type { Permiso } from '../constants/roles.constant.js';
import { AccesoPolicy } from '../policies/acceso.policy.js';

/**
 * CAPA 5 en una ruta: exige un permiso.
 *
 * Uso:
 *   @Get('bitacora')
 *   @Requiere(Permiso.BITACORA_VER)
 *   verBitacora() { ... }
 *
 * Respuestas: 401 si no hay identidad firmada, 403 si el rol no tiene el permiso.
 *
 * Importante: TODA ruta debe tener @Requiere(), @Can.Anyone() o @Public().
 * Si no tiene ninguno, responde 403 (denegado por defecto).
 */
export function Requiere(permiso: Permiso) {
  return Can(AccesoPolicy, 'tiene', () => [permiso] as const);
}
