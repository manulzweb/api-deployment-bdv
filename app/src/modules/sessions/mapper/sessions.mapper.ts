import type { Page } from '../../../common/dto/page.js';
import type { SessionPageResponse } from '../dto/session-response.dto.js';
import type { UserSession } from '../sessions.types.js';

export const SessionsMapper = {
  toPageResponse(
    page: Page<UserSession>,
    currentSessionId: string,
  ): SessionPageResponse {
    return {
      data: page.data.map((session) => ({
        id: session.id,
        ipAddress: session.ipAddress,
        userAgent: session.userAgent,
        createdAt: session.createdAt.toISOString(),
        expiresAt: session.expiresAt.toISOString(),
        current: session.id === currentSessionId,
      })),
      meta: page.meta,
    };
  },
};
