/**
 * Lets a new user choose their first password. The account is created without
 * one, so nobody ever handles a password in clear text.
 */
export abstract class AccountInvitation {
  /** Never throws: a failed email must not undo the creation of the account. */
  abstract send(email: string): Promise<void>;
}
