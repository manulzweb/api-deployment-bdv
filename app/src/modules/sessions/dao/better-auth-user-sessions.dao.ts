import { Inject, Injectable } from '@nestjs/common';
import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type { BetterAuth } from '../../auth/config/better-auth.config.js';
import { BETTER_AUTH } from '../../auth/constants/auth.tokens.js';
import type { UserSession } from '../sessions.types.js';
import { UserSessionsDao } from './user-sessions.dao.js';

const MODEL = 'session';

/**
 * DATA LAYER: the `session` table through the better-auth adapter. Its own
 * list and revoke routes are not used: they need the session cookie, return the
 * tokens and refuse a session older than one day.
 */
@Injectable()
export class BetterAuthUserSessionsDao extends UserSessionsDao {
  constructor(@Inject(BETTER_AUTH) private readonly auth: BetterAuth) {
    super();
  }

  async findActive(
    userId: string,
    { page, limit }: PaginationQueryDto,
  ): Promise<PageRows<UserSession>> {
    const { adapter } = await this.auth.$context;
    const where = [
      { field: 'userId', value: userId },
      { field: 'expiresAt', operator: 'gt' as const, value: new Date() },
    ];
    const [rows, total] = await Promise.all([
      adapter.findMany<UserSession>({
        model: MODEL,
        where,
        limit,
        offset: (page - 1) * limit,
        sortBy: { field: 'createdAt', direction: 'desc' },
      }),
      adapter.count({ model: MODEL, where }),
    ]);
    return { data: rows.map((row) => toSession(row)), total };
  }

  async revoke(userId: string, sessionId: string): Promise<boolean> {
    const { adapter } = await this.auth.$context;
    const deleted = await adapter.deleteMany({
      model: MODEL,
      where: [
        { field: 'id', value: sessionId },
        { field: 'userId', value: userId },
      ],
    });
    return deleted > 0;
  }

  async revokeOthers(userId: string, keptSessionId: string): Promise<number> {
    const { adapter } = await this.auth.$context;
    return adapter.deleteMany({
      model: MODEL,
      where: [
        { field: 'userId', value: userId },
        { field: 'id', operator: 'ne', value: keptSessionId },
      ],
    });
  }
}

/** Copies only the known fields: the row also carries the session token. */
function toSession(row: UserSession): UserSession {
  return {
    id: row.id,
    ipAddress: row.ipAddress || null,
    userAgent: row.userAgent || null,
    createdAt: new Date(row.createdAt),
    expiresAt: new Date(row.expiresAt),
  };
}
