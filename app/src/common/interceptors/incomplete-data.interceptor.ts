import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import type { Observable } from 'rxjs';
import type { AuthUser } from '../decorators/index.js';
import { ConsolidatedDataStatus } from '../ports/consolidated-data-status.js';

/** Ids, separated by commas, of the IES whose data is missing. */
export const INCOMPLETE_IES_HEADER = 'X-Incomplete-Ies';

/**
 * Warns in every GET that the consolidated data of some IES in the scope of the
 * user is temporarily unavailable, so no list or total passes as complete.
 */
@Injectable()
export class IncompleteDataInterceptor implements NestInterceptor {
  constructor(private readonly status: ConsolidatedDataStatus) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    const http = context.switchToHttp();
    const { method, user } = http.getRequest<Request & { user?: AuthUser }>();
    if (method === 'GET' && user) {
      const missing = inScope(await this.status.missingIes(), user);
      if (missing.length) {
        http
          .getResponse<Response>()
          .setHeader(INCOMPLETE_IES_HEADER, missing.join(','));
      }
    }
    return next.handle();
  }
}

function inScope(iesIds: string[], { scope }: AuthUser): string[] {
  if (scope.type === 'GLOBAL') return iesIds;
  return iesIds.filter((id) => id === scope.iesId);
}
