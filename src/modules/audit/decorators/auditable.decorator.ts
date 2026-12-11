import { SetMetadata } from '@nestjs/common';
import type { AuditAction } from '../../../generated/prisma/enums.js';

export const AUDITABLE_KEY = 'auditable';

export interface AuditableOptions {
  /**
   * Prisma model name (e.g. 'AppUser', 'Student') or the delegate name
   * (e.g. 'appUser'). Used to read the previous value from the base client
   * before running the handler.
   */
  prismaModel: string;
  /** Logical name of the audited entity (e.g. 'AppUser', 'ScholarshipPlan'). */
  entity: string;
  action: AuditAction;
  /** When true, requires body.reason to have at least 5 characters. */
  requiresReason?: boolean;
}

/**
 * Marks a handler so AuditInterceptor records the operation in AuditLog.
 *
 * Example:
 *   @Auditable({
 *     prismaModel: 'AppUser',
 *     entity: 'AppUser',
 *     action: AuditAction.STATUS_CHANGE,
 *     requiresReason: true,
 *   })
 */
export const Auditable = (options: AuditableOptions): MethodDecorator =>
  SetMetadata(AUDITABLE_KEY, options);
