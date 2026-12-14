/**
 * Rows as they come from the database (better-auth `session` and `user`
 * tables). They are NOT trusted for authorization until
 * AuthenticatedUserService validates them.
 */

export interface SessionRecord {
  id: string;
  userId: string;
  expiresAt: Date;
}

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  role: string;
  status: string;
  iesId: string | null;
  studentId: string | null;
}
