/**
 * Filas tal como vienen de la base de datos (tablas `session` y `user` de better-auth).
 * Todavía NO son confiables para autorizar: primero las valida
 * UsuarioAutenticadoService.
 */

export interface SesionRegistro {
  id: string;
  userId: string;
  expiresAt: Date;
}

export interface UsuarioRegistro {
  id: string;
  email: string;
  nombre: string;
  rol: string;
  iesId: string | null;
  estudianteId: string | null;
}
