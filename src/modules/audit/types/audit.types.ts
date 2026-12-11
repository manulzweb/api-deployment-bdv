import type { UserRole } from '../../../generated/prisma/enums.js';

/**
 * Minimum shape that `request.user` must expose once the Auth module connects
 * its JwtStrategy. Both `id` and `sub` are accepted so the audit module is not
 * coupled to the exact claim the Auth teammate uses.
 *
 * `rol` / `nombre` are kept as legacy aliases so the audit module also works
 * with the HU-23 `Usuario` interface while that module migrates to English.
 */
export interface AuthenticatedUser {
  id?: string;
  sub?: string;
  role?: UserRole | string;
  rol?: UserRole | string;
  iesId?: string | null;
  alcance?: { tipo: string; iesId?: string | null };
  name?: string;
  nombre?: string;
}

/** Normalized identity consumed by AuditService. */
export interface AuditUser {
  id: string;
  role: UserRole | string;
  iesId: string | null;
  name?: string;
}

export interface AuthenticatedRequest {
  user?: AuthenticatedUser;
  body?: Record<string, unknown>;
  params?: Record<string, string>;
  query?: Record<string, unknown>;
  headers?: Record<string, string | string[] | undefined>;
  ip?: string;
  socket?: { remoteAddress?: string };
}

/**
 * Returns null when there is no valid authenticated identity. Controllers and
 * interceptors fail closed (401) in that case: audit must never be exposed or
 * recorded as anonymous.
 */
export function resolveUser(
  user: AuthenticatedUser | undefined,
): AuditUser | null {
  if (!user) return null;

  const id = user.id ?? user.sub;
  const role = user.role ?? user.rol;
  if (!id || !role) return null;

  const iesId =
    user.iesId ??
    (user.alcance?.tipo === 'IES' ? (user.alcance.iesId ?? null) : null);

  return {
    id,
    role,
    iesId,
    name: user.name ?? user.nombre,
  };
}
