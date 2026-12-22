import type { Transaction } from '../../../common/ports/transaction-runner.js';

export interface NewStudentAccount {
  beneficiaryId: string;
  email: string;
  name: string;
  iesId: string;
}

export interface StudentAccountChanges {
  beneficiaryId: string;
  email?: string;
  name?: string;
}

export interface StudentAccount {
  id: string;
  email: string;
  name: string;
}

/** The account after an update, and what the update means for its access. */
export interface StudentAccountUpdate extends StudentAccount {
  /** The sign-in email is now a different address (letter case aside). */
  emailChanged: boolean;
  /** The student already chose a password, so no invitation is needed. */
  hasPassword: boolean;
}

/** The account as an invitation needs it, read under its lock. */
export interface AccountToInvite extends StudentAccount {
  hasPassword: boolean;
}

/** A unique user email rejected a create or update. */
export class StudentEmailUniqueViolationError extends Error {
  constructor() {
    super('Student email is already in use.');
    this.name = StudentEmailUniqueViolationError.name;
  }
}

/** Data access for a student's Better Auth user row. */
export abstract class StudentAccountDao {
  abstract create(
    data: NewStudentAccount,
    tx: Transaction,
  ): Promise<StudentAccount>;
  /**
   * Changes the name or email. A new email also clears `emailVerified`, since
   * nobody has verified the new address. Null when the beneficiary has no
   * account (a record older than the accounts).
   */
  abstract update(
    data: StudentAccountChanges,
    tx: Transaction,
  ): Promise<StudentAccountUpdate | null>;
  /**
   * Ends what the previous email could still use: the pending password links
   * (invitations and recoveries) and the open sessions of the account.
   */
  abstract revokeCredentials(userId: string, tx: Transaction): Promise<void>;
  /**
   * Runs `work` while the account row is locked against email changes (`FOR
   * SHARE`), with the account as it is now (null if it no longer exists). An
   * email change waits until `work` ends, then revokes what it created.
   */
  abstract withLockedAccount(
    userId: string,
    work: (account: AccountToInvite | null) => Promise<void>,
  ): Promise<void>;
  abstract isEmailInUse(email: string): Promise<boolean>;
}
