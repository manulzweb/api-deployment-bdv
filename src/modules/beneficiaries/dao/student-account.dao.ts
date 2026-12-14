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
  abstract update(
    data: StudentAccountChanges,
    tx: Transaction,
  ): Promise<StudentAccount | null>;
  abstract isEmailInUse(email: string): Promise<boolean>;
}
