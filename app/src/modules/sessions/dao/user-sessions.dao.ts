import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type { UserSession } from '../sessions.types.js';

export abstract class UserSessionsDao {
  /** Sessions that have not expired, the newest first. */
  abstract findActive(
    userId: string,
    pagination: PaginationQueryDto,
  ): Promise<PageRows<UserSession>>;

  /** Ends one session of the user; false when the user has no such session. */
  abstract revoke(userId: string, sessionId: string): Promise<boolean>;

  /** Ends every session of the user but one; returns how many. */
  abstract revokeOthers(userId: string, keptSessionId: string): Promise<number>;
}
