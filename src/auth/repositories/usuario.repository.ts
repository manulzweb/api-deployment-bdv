import { Inject, Injectable } from '@nestjs/common';
import type { BetterAuth } from '../config/better-auth.config.js';
import { BETTER_AUTH } from '../constants/auth.tokens.js';
import type { UsuarioRegistro } from '../interfaces/registros.interface.js';

/** Forma de la fila `user` con los campos extra que definimos en better-auth.config.ts. */
interface FilaUsuario {
  id: string;
  email: string;
  name: string;
  role?: unknown;
  iesId?: string | null;
  estudianteId?: string | null;
}

/**
 * CAPA DE DATOS: lectura de la tabla `user`.
 * Usa el adaptador de better-auth, así funciona igual con pg, Prisma o Drizzle.
 */
@Injectable()
export class UsuarioRepository {
  constructor(@Inject(BETTER_AUTH) private readonly auth: BetterAuth) {}

  async buscarPorId(id: string): Promise<UsuarioRegistro | null> {
    const ctx = await this.auth.$context;
    const fila = (await ctx.internalAdapter.findUserById(
      id,
    )) as FilaUsuario | null;

    if (!fila) {
      return null;
    }

    return {
      id: fila.id,
      email: fila.email,
      nombre: fila.name,
      rol: typeof fila.role === 'string' ? fila.role : '',
      iesId: fila.iesId ?? null,
      estudianteId: fila.estudianteId ?? null,
    };
  }
}
