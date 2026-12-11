import { Can } from '@nestjs/authorization';
import type { Permission } from '../constants/roles.constants.js';
import { AccessPolicy } from '../policies/access.policy.js';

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
  return Can(AccessPolicy, 'has', () => permissions);
}
