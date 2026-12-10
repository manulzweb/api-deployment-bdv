import type { RolUsuario } from '../../../generated/prisma/enums.js';

/**
 * Forma mínima que debe exponer el objeto `request.user` una vez que el módulo
 * de Auth conecte su JwtStrategy. Se acepta `id` o `sub` para no acoplar la
 * auditoría al nombre exacto que use el compañero de Auth.
 */
export interface UsuarioAutenticado {
  id?: string;
  sub?: string;
  rol?: RolUsuario | string;
  iesId?: string | null;
  nombre?: string;
}

/** Identidad normalizada que consume AuditService. */
export interface UsuarioAuditoria {
  id: string;
  rol: RolUsuario | string;
  iesId: string | null;
  nombre?: string;
}

export interface RequestConUsuario {
  user?: UsuarioAutenticado;
  body?: Record<string, unknown>;
  params?: Record<string, string>;
  query?: Record<string, unknown>;
  headers?: Record<string, string | string[] | undefined>;
  ip?: string;
  socket?: { remoteAddress?: string };
}

/**
 * Devuelve null si no hay una identidad autenticada válida. Los controladores
 * e interceptores fallan cerrado (401) en ese caso: la auditoría nunca debe
 * exponerse ni registrarse como anónima.
 */
export function resolverUsuario(
  usuario: UsuarioAutenticado | undefined,
): UsuarioAuditoria | null {
  if (!usuario) return null;

  const id = usuario.id ?? usuario.sub;
  if (!id || !usuario.rol) return null;

  return {
    id,
    rol: usuario.rol,
    iesId: usuario.iesId ?? null,
    nombre: usuario.nombre,
  };
}
