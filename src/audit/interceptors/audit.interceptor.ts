import {
  Injectable,
  Logger,
  UnauthorizedException,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { mergeMap, type Observable } from 'rxjs';
import type { Usuario } from '../../auth/index.js';
import { describeError } from '../../common/logging/error-details.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from '../audit.service.js';
import {
  AUDITABLE_KEY,
  type AuditableOptions,
} from '../decorators/auditable.decorator.js';
import {
  describeChange,
  readEntityId,
  readReason,
  readSourceIp,
  readStudentId,
  type AuditedRequest,
} from './audited-request.js';
import { sanitizeAuditValue } from './sanitize-audit-value.js';

interface ReadDelegate {
  findUnique?: (args: { where: { id: string } }) => Promise<unknown>;
}

/**
 * Records the handlers marked with `@Auditable(...)` once they succeed. Every
 * other route passes through untouched.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditInterceptor.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    const options = this.reflector.getAllAndOverride<
      AuditableOptions | undefined
    >(AUDITABLE_KEY, [context.getHandler(), context.getClass()]);
    if (!options) return next.handle();

    const request = context.switchToHttp().getRequest<AuditedRequest>();
    const { user } = request;
    // No audited action may run without a known user.
    if (!user) {
      throw new UnauthorizedException(
        'Se requiere un usuario autenticado para ejecutar esta acción auditada.',
      );
    }

    const reason = readReason(request.body, options.requiresReason);
    const oldValue = await this.readOldValue(options, readEntityId(request));

    return next.handle().pipe(
      mergeMap(async (result: unknown) => {
        await this.record(options, request, user, {
          result,
          oldValue,
          reason,
        });
        return result;
      }),
    );
  }

  /** A failure is logged but never undoes the response already produced. */
  private async record(
    { entity, action }: AuditableOptions,
    request: AuditedRequest,
    user: Usuario,
    change: { result: unknown; oldValue: unknown; reason: string | null },
  ): Promise<void> {
    const entityId = readEntityId(request, change.result);
    if (!entityId) {
      this.logger.warn(`Unaudited ${entity}/${action}: no entity id found.`);
      return;
    }

    try {
      await this.auditService.record({
        userId: user.id,
        userRole: user.rol,
        iesId: user.alcance.tipo === 'IES' ? user.alcance.iesId : null,
        action,
        entity,
        entityId,
        studentId: readStudentId(request, change.result),
        oldValue: toJson(change.oldValue),
        newValue: toJson(describeChange(request.body, change.result)),
        reason: change.reason,
        sourceIp: readSourceIp(request),
      });
    } catch (error) {
      this.logger.error(
        `Failed to audit ${entity}#${entityId} (${action}): ${describeError(error)}`,
      );
    }
  }

  private async readOldValue(
    { prismaModel }: AuditableOptions,
    entityId: string | null,
  ): Promise<unknown> {
    const delegate = this.delegateFor(prismaModel);
    if (!entityId || !delegate?.findUnique) return undefined;

    try {
      return await delegate.findUnique({ where: { id: entityId } });
    } catch (error) {
      this.logger.warn(
        `Could not read the previous ${prismaModel}#${entityId}: ${describeError(error)}`,
      );
      return undefined;
    }
  }

  private delegateFor(prismaModel: string): ReadDelegate | undefined {
    const name = prismaModel.charAt(0).toLowerCase() + prismaModel.slice(1);
    const delegate = (this.prisma as unknown as Record<string, unknown>)[name];
    return delegate && typeof delegate === 'object'
      ? (delegate as ReadDelegate)
      : undefined;
  }
}

function toJson(value: unknown): Prisma.InputJsonValue | undefined {
  return value === undefined || value === null
    ? undefined
    : (sanitizeAuditValue(value) as Prisma.InputJsonValue);
}
