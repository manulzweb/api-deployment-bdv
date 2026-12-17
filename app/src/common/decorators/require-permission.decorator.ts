import { applyDecorators } from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import { ApiForbiddenResponse } from '@nestjs/swagger';
import type { Permission } from '../enums/index.js';
import { AccessPolicy } from '../guards/access.policy.js';

/**
 * LAYER 5 on a route: requires a permission. With several, any one is enough.
 *
 * Usage:
 *   @Get('audit')
 *   @RequirePermission(Permission.AUDIT_LOG_VIEW)
 *   list() { ... }
 *
 * Answers 401 without a signed identity and 403 when the role lacks the
 * permission.
 *
 * EVERY route needs @RequirePermission(), @Can.Anyone() or @Public().
 * Without any of them it answers 403 (deny by default).
 */
export function RequirePermission(
  ...permissions: [Permission, ...Permission[]]
) {
  return applyDecorators(
    Can(AccessPolicy, 'has', () => permissions),
    ApiForbiddenResponse({
      description: `Requires one of these permissions: ${permissions.join(', ')}.`,
    }),
  );
}
