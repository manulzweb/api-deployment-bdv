import type { User } from './users.types.js';

/** Who receives the invitation. */
export type InvitedUser = Pick<User, 'id' | 'email' | 'name'>;

/**
 * Lets a new user choose their first password. The account is created without
 * one, so nobody ever handles a password in clear text.
 */
export abstract class AccountInvitation {
  /**
   * Whether the email left. Never throws: a failed email must not undo the
   * creation of the account.
   */
  abstract send(user: InvitedUser): Promise<boolean>;
}
