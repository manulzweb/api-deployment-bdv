/**
 * Decorators shared by every module. Import them from here:
 *   import { CurrentUser, Public, RequirePermission } from '../../common/decorators/index.js';
 */
export { CurrentUser, Public } from '@nestjs/authentication';
export {
  AUDITABLE_KEY,
  Auditable,
  type AuditableOptions,
} from './auditable.decorator.js';
export { RequirePermission } from './require-permission.decorator.js';
export type { AccessScope, AuthUser } from './auth-user.js';
