import {
  BadRequestException,
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { mergeMap, type Observable } from 'rxjs';
import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { AuditService } from '../audit.service.js';
import {
  AUDITABLE_KEY,
  type AuditableOptions,
} from '../decorators/auditable.decorator.js';
import {
  resolveUser,
  type AuthenticatedRequest,
  type AuditUser,
} from '../types/audit.types.js';

// Matched by substring over the normalized key (no separators, lowercase).
// `token` covers refreshToken, accessToken, tokenHash, etc.
const SENSITIVE_KEYS = [
  'password',
  'secret',
  'token',
  'authorization',
  'apikey',
  'cookie',
];

const MAX_REASON_LENGTH = 500;
const MAX_SANITIZATION_DEPTH = 8;
const MAX_STRING_LENGTH = 10_000;

interface ReadDelegate {
  findUnique?: (args: { where: { id: string } }) => Promise<unknown>;
}

/**
 * Global audit interceptor. It only acts on handlers decorated with
 * `@Auditable(...)`; for every other route it is transparent.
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
    const options = this.reflector.getAllAndOverride<AuditableOptions>(
      AUDITABLE_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!options) {
      return next.handle();
    }

    const http = context.switchToHttp();
    const request = http.getRequest<AuthenticatedRequest>();
    const user = resolveUser(request.user);

    // Fail-closed: no auditable action may run without an identity.
    if (!user) {
      throw new UnauthorizedException(
        'Se requiere un usuario autenticado para ejecutar esta acción auditada.',
      );
    }

    const reason = this.extractReason(request.body, options.requiresReason);
    const entityId = this.extractEntityId(request);
    const oldValue = await this.readOldValue(options, entityId);
    const sourceIp = this.extractIp(request);

    return next.handle().pipe(
      mergeMap(async (result: unknown) => {
        await this.recordSafely({
          options,
          user,
          request,
          entityId: this.resolveFinalEntityId(entityId, result),
          oldValue,
          newValue: this.buildNewValue(request.body, result),
          reason,
          sourceIp,
        });

        return result;
      }),
    );
  }

  private extractReason(
    body: Record<string, unknown> | undefined,
    requiresReason?: boolean,
  ): string | null {
    const raw = body?.['reason'] ?? body?.['motivo'];

    if (raw === undefined || raw === null || raw === '') {
      if (requiresReason) {
        throw new BadRequestException(
          'El motivo es obligatorio para esta acción y debe tener al menos 5 caracteres.',
        );
      }
      return null;
    }

    if (typeof raw !== 'string') {
      throw new BadRequestException('El motivo debe ser texto.');
    }

    const reason = raw.trim();
    if (requiresReason && reason.length < 5) {
      throw new BadRequestException(
        'El motivo debe tener al menos 5 caracteres.',
      );
    }
    if (reason.length > MAX_REASON_LENGTH) {
      throw new BadRequestException(
        `El motivo no puede superar ${MAX_REASON_LENGTH} caracteres.`,
      );
    }

    return reason.length > 0 ? reason : null;
  }

  private extractEntityId(request: AuthenticatedRequest): string | null {
    const fromParams = request.params?.['id'];
    if (typeof fromParams === 'string' && fromParams.length > 0) {
      return fromParams;
    }

    const body = request.body;
    const fromBody =
      body?.['id'] ?? body?.['entityId'] ?? body?.['entidadId'];
    return typeof fromBody === 'string' && fromBody.length > 0
      ? fromBody
      : null;
  }

  private resolveFinalEntityId(
    requestEntityId: string | null,
    result: unknown,
  ): string | null {
    if (requestEntityId) return requestEntityId;
    if (!result || typeof result !== 'object') return null;

    const record = result as Record<string, unknown>;
    const id = record['id'];
    return typeof id === 'string' && id.length > 0 ? id : null;
  }

  private buildNewValue(
    body: Record<string, unknown> | undefined,
    result: unknown,
  ): Prisma.InputJsonValue | undefined {
    const payload: Record<string, unknown> = {};

    if (body && Object.keys(body).length > 0) {
      payload['body'] = this.sanitize(body);
    }

    const summary = this.summarizeResult(result);
    if (summary !== undefined) {
      payload['result'] = summary;
    }

    if (Object.keys(payload).length === 0) {
      return undefined;
    }

    return this.sanitize(payload) as Prisma.InputJsonValue;
  }

  private summarizeResult(result: unknown): unknown {
    if (!result || typeof result !== 'object') return undefined;
    if (Array.isArray(result)) {
      return { type: 'list', total: result.length };
    }

    const record = result as Record<string, unknown>;
    const summary: Record<string, unknown> = {};

    for (const key of [
      'id',
      'status',
      'active',
      'role',
      'iesId',
      'studentId',
      'email',
      'name',
      'updatedAt',
      'deletedAt',
      // Legacy Spanish keys still returned by the HU-23 auth module.
      'estado',
      'activo',
      'rol',
      'estudianteId',
      'nombre',
    ]) {
      if (key in record) {
        summary[key] = record[key];
      }
    }

    return Object.keys(summary).length > 0
      ? this.sanitize(summary)
      : undefined;
  }

  private async readOldValue(
    options: AuditableOptions,
    entityId: string | null,
  ): Promise<Prisma.InputJsonValue | undefined> {
    if (!entityId) return undefined;

    const delegate = this.getDelegate(options.prismaModel);
    if (!delegate?.findUnique) return undefined;

    try {
      const value = await delegate.findUnique({ where: { id: entityId } });
      if (!value || typeof value !== 'object') return undefined;
      return this.sanitize(value) as Prisma.InputJsonValue;
    } catch (error) {
      this.logger.warn(
        `No se pudo leer el valor anterior de ${options.prismaModel}#${entityId}: ${this.errorMessage(error)}`,
      );
      return undefined;
    }
  }

  private getDelegate(prismaModel: string): ReadDelegate | null {
    const key = prismaModel.charAt(0).toLowerCase() + prismaModel.slice(1);
    const client = this.prisma as unknown as Record<string, unknown>;
    const delegate = client[key];

    if (!delegate || typeof delegate !== 'object') {
      return null;
    }

    return delegate as ReadDelegate;
  }

  private sanitize(value: unknown): unknown {
    return this.sanitizeData(value);
  }

  /**
   * Recursively sanitizes without mutating the original:
   * - redacts credentials/tokens
   * - converts Date/BigInt to safe JSON representations
   * - cuts circular references and binaries
   * - limits depth and string size
   */
  private sanitizeData(
    value: unknown,
    depth = 0,
    seen = new WeakSet<object>(),
  ): unknown {
    if (depth > MAX_SANITIZATION_DEPTH) {
      return '[TRUNCATED]';
    }
    if (value === null || value === undefined) return value;
    if (value instanceof Date) return value.toISOString();
    if (typeof value === 'bigint') return value.toString();
    if (typeof value === 'string') {
      return value.length > MAX_STRING_LENGTH
        ? `${value.slice(0, MAX_STRING_LENGTH)}...[TRUNCATED]`
        : value;
    }
    if (typeof value !== 'object') {
      return value;
    }
    if (Buffer.isBuffer(value) || value instanceof Uint8Array) {
      return '[BINARY_REDACTED]';
    }
    if (seen.has(value)) {
      return '[CIRCULAR]';
    }
    seen.add(value);

    if (Array.isArray(value)) {
      return value.map((item) =>
        item === undefined
          ? null
          : this.sanitizeData(item, depth + 1, seen),
      );
    }

    const output: Record<string, unknown> = {};
    for (const [key, content] of Object.entries(
      value as Record<string, unknown>,
    )) {
      if (content === undefined) continue;
      output[key] = this.isSensitiveKey(key)
        ? '[REDACTED]'
        : this.sanitizeData(content, depth + 1, seen);
    }
    return output;
  }

  private isSensitiveKey(key: string): boolean {
    const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, '');
    return SENSITIVE_KEYS.some((sensitive) => normalized.includes(sensitive));
  }

  private extractIp(request: AuthenticatedRequest): string | null {
    const forwarded = request.headers?.['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
      return forwarded.split(',')[0]?.trim() ?? null;
    }
    if (Array.isArray(forwarded) && forwarded[0]) {
      return forwarded[0].split(',')[0]?.trim() ?? null;
    }

    const realIp = request.headers?.['x-real-ip'];
    if (typeof realIp === 'string' && realIp.trim().length > 0) {
      return realIp.trim();
    }

    return request.ip ?? request.socket?.remoteAddress ?? null;
  }

  private async recordSafely(context: {
    options: AuditableOptions;
    user: AuditUser;
    request: AuthenticatedRequest;
    entityId: string | null;
    oldValue?: Prisma.InputJsonValue;
    newValue?: Prisma.InputJsonValue;
    reason: string | null;
    sourceIp: string | null;
  }): Promise<void> {
    const entityId = context.entityId;
    if (!entityId) {
      this.logger.warn(
        `No se registró auditoría para ${context.options.entity}/${context.options.action}: no se pudo resolver entityId.`,
      );
      return;
    }

    try {
      await this.auditService.record({
        userId: context.user.id,
        userRole: String(context.user.role),
        iesId: context.user.iesId,
        action: context.options.action,
        entity: context.options.entity,
        entityId,
        studentId: this.extractStudentId(
          context.request,
          context.newValue,
        ),
        oldValue: context.oldValue,
        newValue: context.newValue,
        reason: context.reason,
        sourceIp: context.sourceIp,
      });
    } catch (error) {
      // Audit must not break the already-executed business response, but the
      // failure should leave an operational trace.
      this.logger.error(
        `Fallo registrando auditoría ${context.options.entity}#${entityId} (${context.options.action}): ${this.errorMessage(error)}`,
      );
    }
  }

  private extractStudentId(
    request: AuthenticatedRequest,
    newValue?: Prisma.InputJsonValue,
  ): string | null {
    const body = request.body;
    const candidates = [
      body?.['studentId'],
      body?.['estudianteId'],
      request.params?.['studentId'],
      request.params?.['estudianteId'],
      this.readJsonField(newValue, 'studentId'),
      this.readJsonField(newValue, 'estudianteId'),
    ];

    for (const candidate of candidates) {
      if (typeof candidate === 'string' && candidate.length > 0) {
        return candidate;
      }
    }

    return null;
  }

  private readJsonField(
    value: Prisma.InputJsonValue | undefined,
    field: string,
  ): unknown {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return undefined;
    }

    const record = value as Record<string, unknown>;
    if (field in record) return record[field];

    const body = record['body'];
    if (body && typeof body === 'object' && !Array.isArray(body)) {
      return (body as Record<string, unknown>)[field];
    }

    const result = record['result'];
    if (result && typeof result === 'object' && !Array.isArray(result)) {
      return (result as Record<string, unknown>)[field];
    }

    return undefined;
  }

  private errorMessage(error: unknown): string {
    if (error instanceof Error) return error.message;
    return String(error);
  }
}
