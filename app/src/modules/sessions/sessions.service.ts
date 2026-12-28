import {
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { AuthUser } from '../../common/decorators/index.js';
import type { Page } from '../../common/dto/page.js';
import type { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';
import { AuditLogWriter } from '../../common/ports/audit-log-writer.js';
import { AuthContextCache } from '../../common/ports/auth-context-cache.js';
import { describeError } from '../../common/utils/error-details.js';
import { NoAuthContextCache } from '../../common/utils/pass-through-caches.js';
import { toPage } from '../../common/utils/to-page.js';
import { AuditAction } from '../../generated/prisma/enums.js';
import { UserSessionsDao } from './dao/user-sessions.dao.js';
import type { UserSession } from './sessions.types.js';

/** The open sessions of the signed-in user, who only reaches their own. */
@Injectable()
export class SessionsService {
  private readonly logger = new Logger(SessionsService.name);

  constructor(
    private readonly sessions: UserSessionsDao,
    private readonly audit: AuditLogWriter,
    @Optional()
    private readonly cache: AuthContextCache = new NoAuthContextCache(),
  ) {}

  async findOwn(
    user: AuthUser,
    pagination: PaginationQueryDto,
  ): Promise<Page<UserSession>> {
    const { data, total } = await this.sessions.findActive(user.id, pagination);
    return toPage(data, total, pagination);
  }

  async revoke(
    user: AuthUser,
    sessionId: string,
    sourceIp: string,
  ): Promise<void> {
    await this.cache.changing(user.id);
    if (!(await this.sessions.revoke(user.id, sessionId))) {
      throw new NotFoundException(`Session "${sessionId}" does not exist.`);
    }
    await this.record(user, sourceIp, {
      event: 'session_revoked',
      sessionId,
    });
  }

  /** Ends every session but the one of this request; returns how many. */
  async revokeOthers(user: AuthUser, sourceIp: string): Promise<number> {
    await this.cache.changing(user.id);
    const closedCount = await this.sessions.revokeOthers(
      user.id,
      user.sessionId,
    );
    if (closedCount > 0) {
      await this.record(user, sourceIp, {
        event: 'other_sessions_revoked',
        closedCount,
      });
    }
    return closedCount;
  }

  private async record(
    user: AuthUser,
    sourceIp: string,
    newValue: Record<string, string | number>,
  ): Promise<void> {
    try {
      await this.audit.record({
        userId: user.id,
        userRole: user.role,
        iesId: user.scope.type === 'IES' ? user.scope.iesId : null,
        action: AuditAction.UPDATE,
        entity: 'User',
        entityId: user.id,
        newValue,
        sourceIp,
      });
    } catch (error) {
      // The session is already closed: a failed audit must not reopen it.
      this.logger.error(
        `Failed to audit the closed sessions: ${describeError(error)}`,
      );
    }
  }
}
