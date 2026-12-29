import type { Page } from '../../../common/dto/page.js';
import type { Role, UserStatus } from '../../../common/enums/index.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type { User } from '../users.types.js';

export interface NewUser {
  email: string;
  name: string;
  role: Role;
  status: UserStatus;
  iesId: string | null;
  studentId: string | null;
}

export interface UserFilter {
  staffOnly?: 'true';
  role?: Role;
  status?: UserStatus;
  iesId?: string;
  search?: string;
}

export abstract class UsersDao {
  abstract create(data: NewUser): Promise<User>;
  abstract findById(id: string, tx?: Transaction): Promise<User | null>;
  /** Compares the email ignoring case. */
  abstract findByEmail(email: string): Promise<User | null>;
  /** Returns one page sorted by name. */
  abstract findAll(
    filter: UserFilter,
    pagination: PaginationQueryDto,
  ): Promise<Page<User>>;
  abstract update(
    id: string,
    changes: Partial<Omit<NewUser, 'email' | 'studentId'>>,
    tx?: Transaction,
  ): Promise<User>;
  /** Active administrators other than `excludedId`. */
  abstract countActiveAdmins(
    excludedId: string,
    tx?: Transaction,
  ): Promise<number>;
  /** Closes every open session of the user. */
  abstract revokeSessions(userId: string, tx?: Transaction): Promise<void>;
  /**
   * Runs `work` in one transaction that first locks the account `id` and
   * every active administrator. Two changes that could each take one away wait
   * for each other, so the second one counts the administrators the first one
   * left.
   */
  abstract withAdminsLocked<T>(
    id: string,
    work: (tx: Transaction) => Promise<T>,
  ): Promise<T>;
}
