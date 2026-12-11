/**
 * Public API of the auth module for the other modules. Always import from here:
 *   import { RequirePermission, Permission, ScopeService, type AuthUser } from './index.js';
 */
export { AuthModule } from './auth.module.js';
export { mountBetterAuth } from './setup/mount-better-auth.js';
export { RequirePermission } from './decorators/require-permission.decorator.js';
export { ScopeService } from './services/scope.service.js';
export { Permission, Role } from './constants/roles.constants.js';
export type {
  AuthUser,
  AccessScope,
} from './interfaces/auth-user.interface.js';
