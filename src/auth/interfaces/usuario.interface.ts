import type { Permiso, Rol } from '../constants/roles.constant.js';

/**
 * Qué datos puede ver el usuario (regla 12 del documento):
 * - GLOBAL: el Admin ve todo.
 * - IES: el Operador solo ve su universidad.
 * - ESTUDIANTE: el estudiante solo ve sus propios datos.
 */
export type Alcance =
  | { tipo: 'GLOBAL' }
  | { tipo: 'IES'; iesId: string }
  | { tipo: 'ESTUDIANTE'; estudianteId: string; iesId: string | null };

/**
 * El usuario que hace la petición.
 *
 * Se arma SOLO en el servidor:
 * - `id` y `sesionId` salen del JWT, después de verificar su firma.
 * - Todo lo demás (rol, alcance, permisos) se lee de la base de datos.
 *
 * En un controlador se obtiene con @CurrentUser().
 */
export interface Usuario {
  id: string;
  sesionId: string;
  email: string;
  nombre: string;
  rol: Rol;
  alcance: Alcance;
  permisos: Permiso[];
}

// Le dice a @nestjs/authentication que nuestro usuario es `Usuario`,
// así @CurrentUser() queda bien tipado.
declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: Usuario;
  }
}
