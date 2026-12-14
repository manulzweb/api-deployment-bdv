import {
  StudentAccountDao,
  StudentEmailUniqueViolationError,
  type StudentAccount,
} from '../../src/modules/beneficiaries/dao/student-account.dao.js';

/** In-memory public user DAO used by beneficiary unit and HTTP tests. */
export class InMemoryStudentAccountDao extends StudentAccountDao {
  readonly rows = new Map<
    string,
    StudentAccount & { beneficiaryId: string; iesId: string }
  >();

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
    };
    this.rows.set(data.beneficiaryId, row);
    return row;
  }

  async update(data: {
    beneficiaryId: string;
    email?: string;
    name?: string;
  }): Promise<StudentAccount | null> {
    const row = this.rows.get(data.beneficiaryId);
    if (!row) return null;
    if (
      data.email &&
      [...this.rows.values()].some(
        (item) =>
          item.beneficiaryId !== data.beneficiaryId &&
          item.email.toLowerCase() === data.email?.toLowerCase(),
      )
    )
      throw new StudentEmailUniqueViolationError();
    const updated = {
      ...row,
      ...(data.email !== undefined && { email: data.email.toLowerCase() }),
      ...(data.name !== undefined && { name: data.name }),
    };
    this.rows.set(data.beneficiaryId, updated);
    return updated;
  }

  async isEmailInUse(email: string): Promise<boolean> {
    return [...this.rows.values()].some(
      ({ email: stored }) => stored.toLowerCase() === email.toLowerCase(),
    );
  }
}
