import {
  StudentAccountDao,
  StudentEmailUniqueViolationError,
  type StudentAccount,
  type StudentAccountChanges,
  type AccountToInvite,
  type StudentAccountUpdate,
} from '../../src/modules/beneficiaries/dao/student-account.dao.js';

type StoredAccount = StudentAccount & {
  beneficiaryId: string;
  iesId: string;
  emailVerified: boolean;
  hasPassword: boolean;
};

/** In-memory public user DAO used by beneficiary unit and HTTP tests. */
export class InMemoryStudentAccountDao extends StudentAccountDao {
  readonly rows = new Map<string, StoredAccount>();
  /** Every update, with the transaction it ran in. */
  readonly updates: Array<{ data: StudentAccountChanges; tx: unknown }> = [];
  /** Accounts whose links and sessions were revoked, with the transaction. */
  readonly revoked: Array<{ userId: string; tx: unknown }> = [];
  failNextUpdateWith: Error | null = null;

  async create(data: {
    beneficiaryId: string;
    email: string;
    name: string;
    iesId: string;
  }): Promise<StudentAccount> {
    if (await this.isEmailInUse(data.email))
      throw new StudentEmailUniqueViolationError();
    const row = {
      id: `user-${data.beneficiaryId}`,
      email: data.email.toLowerCase(),
      name: data.name,
      beneficiaryId: data.beneficiaryId,
      iesId: data.iesId,
      emailVerified: false,
      hasPassword: false,
    };
    this.rows.set(data.beneficiaryId, row);
    return { id: row.id, email: row.email, name: row.name };
  }

  async update(
    data: StudentAccountChanges,
    tx?: unknown,
  ): Promise<StudentAccountUpdate | null> {
    this.updates.push({ data, tx });
    if (this.failNextUpdateWith) throw this.failNextUpdateWith;
    const row = this.rows.get(data.beneficiaryId);
    if (!row) return null;
    const email = data.email?.toLowerCase();
    if (
      email !== undefined &&
      [...this.rows.values()].some(
        (item) =>
          item.beneficiaryId !== data.beneficiaryId && item.email === email,
      )
    )
      throw new StudentEmailUniqueViolationError();
    const emailChanged = email !== undefined && email !== row.email;
    const updated = {
      ...row,
      ...(email !== undefined && { email }),
      ...(data.name !== undefined && { name: data.name }),
      emailVerified: emailChanged ? false : row.emailVerified,
    };
    this.rows.set(data.beneficiaryId, updated);
    return {
      id: updated.id,
      email: updated.email,
      name: updated.name,
      emailChanged,
      hasPassword: updated.hasPassword,
    };
  }

  async revokeCredentials(userId: string, tx?: unknown): Promise<void> {
    this.revoked.push({ userId, tx });
  }

  async withLockedAccount(
    userId: string,
    work: (account: AccountToInvite | null) => Promise<void>,
  ): Promise<void> {
    const row = [...this.rows.values()].find(({ id }) => id === userId);
    await work(
      row
        ? {
            id: row.id,
            email: row.email,
            name: row.name,
            hasPassword: row.hasPassword,
          }
        : null,
    );
  }

  async isEmailInUse(email: string): Promise<boolean> {
    return [...this.rows.values()].some(
      ({ email: stored }) => stored.toLowerCase() === email.toLowerCase(),
    );
  }
}
