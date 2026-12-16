/**
 * Public API of the auth module for the rest of the app. Shared decorators,
 * enums and the AuthUser type live in src/common.
 */
export { AuthModule } from './auth.module.js';
export { mountBetterAuth } from './setup/mount-better-auth.js';
export { ScopeService } from './services/scope.service.js';
