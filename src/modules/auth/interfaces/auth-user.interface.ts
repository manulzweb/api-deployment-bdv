import type { Permission, Role } from '../constants/roles.constants.js';

/**
 * Data a user may see (rule 12 of the functional design):
 * - GLOBAL: the Admin sees everything.
 * - IES: an IES operator only sees its own institution.
 * - STUDENT: a student only sees its own data.
 */
export type AccessScope =
  | { type: 'GLOBAL' }
  | { type: 'IES'; iesId: string }
  | { type: 'STUDENT'; studentId: string; iesId: string | null };

/**
 * The user making the request, built ONLY on the server:
 * - `id` and `sessionId` come from the JWT once its signature is verified.
 * - Everything else (role, scope, permissions) is read from the database.
 *
 * Controllers get it with @CurrentUser().
 */
export interface AuthUser {
  id: string;
  sessionId: string;
  email: string;
  name: string;
  role: Role;
  scope: AccessScope;
  permissions: Permission[];
}

// Tells @nestjs/authentication that our user is `AuthUser`, so
// @CurrentUser() is typed.
declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: AuthUser;
  }
}
