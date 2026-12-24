import { Injectable, Optional } from '@nestjs/common';
import { AuthContextCache } from '../../../common/ports/auth-context-cache.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { NoAuthContextCache } from '../../../common/utils/pass-through-caches.js';
import type { Beneficiary } from '../beneficiaries.types.js';
import { EmailInUseException } from '../beneficiary.errors.js';
import {
  StudentAccountDao,
  StudentEmailUniqueViolationError,
  type StudentAccount,
  type StudentAccountUpdate,
} from '../dao/student-account.dao.js';

/** Keeps the sign-in account of a student in step with the beneficiary. */
@Injectable()
export class StudentAccountsService {
  constructor(
    private readonly studentAccounts: StudentAccountDao,
    @Optional()
    private readonly sessions: AuthContextCache = new NoAuthContextCache(),
  ) {}

  async assertEmailIsAvailable(email: string): Promise<void> {
    if (await this.studentAccounts.isEmailInUse(email))
      throw new EmailInUseException();
  }

  async create(
    beneficiary: Beneficiary,
    tx: Transaction,
  ): Promise<StudentAccount> {
    try {
      return await this.studentAccounts.create(
        {
          beneficiaryId: beneficiary.id,
          email: beneficiary.email,
          name: beneficiary.fullName,
          iesId: beneficiary.iesId,
        },
        tx,
      );
    } catch (error) {
      throw toEmailConflict(error);
    }
  }

  /**
   * Keeps the name and the sign-in email of the account equal to the record.
   * A link or session obtained through the old email must not survive the
   * change; the revocation is undone with the edit if the transaction fails.
   */
  async sync(
    beneficiaryId: string,
    { email, fullName }: { email?: string; fullName?: string },
    tx: Transaction,
  ): Promise<StudentAccountUpdate | null> {
    if (email === undefined && fullName === undefined) return null;
    const account = await this.update(
      { beneficiaryId, email, name: fullName },
      tx,
    );
    if (account?.emailChanged) {
      await this.sessions.changing(account.id);
      await this.studentAccounts.revokeCredentials(account.id, tx);
    }
    return account;
  }

  private async update(
    changes: Parameters<StudentAccountDao['update']>[0],
    tx: Transaction,
  ): Promise<StudentAccountUpdate | null> {
    try {
      return await this.studentAccounts.update(changes, tx);
    } catch (error) {
      throw toEmailConflict(error);
    }
  }
}

/** Another request may take the email between the check and the write. */
function toEmailConflict(error: unknown): unknown {
  return error instanceof StudentEmailUniqueViolationError
    ? new EmailInUseException()
    : error;
}
