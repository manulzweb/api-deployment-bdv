import {
  Injectable,
  Logger,
  NotFoundException,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { catchError, concatMap, type Observable } from 'rxjs';
import {
  CONSOLIDATED_READ,
  type ConsolidatedReadKind,
} from '../decorators/consolidated-read.decorator.js';
import type { AuthUser } from '../decorators/index.js';
import { IesDataUnavailableException } from '../exceptions/ies-data-unavailable.exception.js';
import { ConsolidatedDataStatus } from '../ports/consolidated-data-status.js';

type ConsolidatedRequest = Request & { user?: AuthUser };

/**
 * Answers 503 instead of a partial result. It covers only the IES the request
 * asks about: the one of the user, or the `iesId` filter; all of them when
 * neither narrows it.
 */
@Injectable()
export class ConsolidatedReadInterceptor implements NestInterceptor {
  private readonly logger = new Logger(ConsolidatedReadInterceptor.name);
  private reported = '';

  constructor(
    private readonly reflector: Reflector,
    private readonly status: ConsolidatedDataStatus,
  ) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    const request = context.switchToHttp().getRequest<ConsolidatedRequest>();
    // The class covers the writes of the controllers of IES data: they may find
    // their record through the views, so a miss is as doubtful as in a read.
    const kind = this.reflector.getAllAndOverride<
      ConsolidatedReadKind | undefined
    >(CONSOLIDATED_READ, [context.getHandler(), context.getClass()]);
    const { user } = request;
    if (!kind || !user) return next.handle();
    const target = targetIes(request, user);

    // A record of an available IES is still served: only a miss is doubtful.
    if (kind === 'record') {
      return next.handle().pipe(
        catchError(async (error: unknown) => {
          if (error instanceof NotFoundException) await this.assert(target);
          throw error;
        }),
      );
    }

    await this.assert(target);
    return next.handle().pipe(
      // Checked again: an IES may have left the views while the query ran.
      concatMap(async (body: unknown) => {
        await this.assert(target);
        return body;
      }),
    );
  }

  private async assert(target: string | undefined): Promise<void> {
    const all = await this.status.missingIes({ fresh: true });
    this.report(all);
    const missing = target ? all.filter((id) => id === target) : all;
    if (missing.length) throw new IesDataUnavailableException(missing);
  }

  /** One log line per change, so monitoring can alert without being flooded. */
  private report(missing: string[]): void {
    const ids = missing.join(',');
    if (ids === this.reported) return;
    this.reported = ids;
    if (ids) this.logger.error(`IES_DATA_UNAVAILABLE ies=${ids}`);
    else this.logger.log('IES_DATA_UNAVAILABLE cleared');
  }
}

function targetIes(
  request: ConsolidatedRequest,
  { scope }: AuthUser,
): string | undefined {
  if (scope.type !== 'GLOBAL') return scope.iesId ?? undefined;
  const body = request.body as { iesId?: unknown } | undefined;
  const asked = request.query?.iesId ?? body?.iesId;
  // Trimmed as the schemas do, or 'ies-c ' would pass as another IES.
  return typeof asked === 'string' ? asked.trim() || undefined : undefined;
}
