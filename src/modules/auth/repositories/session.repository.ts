import { Inject, Injectable } from '@nestjs/common';
import type { BetterAuth } from '../config/better-auth.config.js';
import { BETTER_AUTH } from '../constants/auth.tokens.js';
import type { SessionRecord } from '../interfaces/records.interface.js';

/**
 * DATA LAYER: reads the `session` table through the better-auth adapter, so
 * it works the same with pg, Prisma or Drizzle.
 */
@Injectable()
export class SessionRepository {
  constructor(@Inject(BETTER_AUTH) private readonly auth: BetterAuth) {}

  async findById(sessionId: string): Promise<SessionRecord | null> {
    const ctx = await this.auth.$context;

    const row = await ctx.adapter.findOne<{
      id: string;
      userId: string;
      expiresAt: Date | string;
    }>({
      model: 'session',
      where: [{ field: 'id', value: sessionId }],
    });

    if (!row) {
      return null;
    }

    return {
      id: row.id,
      userId: row.userId,
      expiresAt: new Date(row.expiresAt),
    };
  }
}
