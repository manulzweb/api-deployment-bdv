import { Inject, Injectable } from '@nestjs/common';
import type { BetterAuth } from '../config/better-auth.config.js';
import { BETTER_AUTH } from '../constants/auth.tokens.js';
import type { UserRecord } from '../interfaces/records.interface.js';

/** `user` row with the extra fields defined in better-auth.config.ts. */
interface UserRow {
  id: string;
  email: string;
  name: string;
  role?: unknown;
  status?: unknown;
  iesId?: string | null;
  studentId?: string | null;
}

/**
 * DATA LAYER: reads the `user` table through the better-auth adapter, so it
 * works the same with pg, Prisma or Drizzle.
 */
@Injectable()
export class UserDao {
  constructor(@Inject(BETTER_AUTH) private readonly auth: BetterAuth) {}

  async findById(id: string): Promise<UserRecord | null> {
    const ctx = await this.auth.$context;
    const row = (await ctx.internalAdapter.findUserById(id)) as UserRow | null;

    if (!row) {
      return null;
    }

    return {
      id: row.id,
      email: row.email,
      name: row.name,
      role: typeof row.role === 'string' ? row.role : '',
      status: typeof row.status === 'string' ? row.status : '',
      iesId: row.iesId ?? null,
      studentId: row.studentId ?? null,
    };
  }
}
