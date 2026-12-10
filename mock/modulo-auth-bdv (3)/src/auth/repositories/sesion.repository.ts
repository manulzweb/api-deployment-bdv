import { Inject, Injectable } from '@nestjs/common';
import type { BetterAuth } from '../config/better-auth.config.js';
import { BETTER_AUTH } from '../constants/auth.tokens.js';
import type { SesionRegistro } from '../interfaces/registros.interface.js';

/**
 * CAPA DE DATOS: lectura de la tabla `session`.
 * Usa el adaptador de better-auth, así funciona igual con pg, Prisma o Drizzle.
 */
@Injectable()
export class SesionRepository {
  constructor(@Inject(BETTER_AUTH) private readonly auth: BetterAuth) {}

  async buscarPorId(sesionId: string): Promise<SesionRegistro | null> {
    const ctx = await this.auth.$context;

    const fila = await ctx.adapter.findOne<{
      id: string;
      userId: string;
      expiresAt: Date | string;
    }>({
      model: 'session',
      where: [{ field: 'id', value: sesionId }],
    });

    if (!fila) {
      return null;
    }

    return {
      id: fila.id,
      userId: fila.userId,
      expiresAt: new Date(fila.expiresAt),
    };
  }
}
