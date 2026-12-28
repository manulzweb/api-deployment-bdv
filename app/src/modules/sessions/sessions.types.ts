/** An open session of a user. It never carries the session token. */
export interface UserSession {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: Date;
  expiresAt: Date;
}
