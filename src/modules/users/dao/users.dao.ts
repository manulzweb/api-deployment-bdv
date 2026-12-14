import type { Page } from '../../../common/dto/page.js';
import type { Role, UserStatus } from '../../../common/enums/index.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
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
  role?: Role;
  status?: UserStatus;
  iesId?: string;
  search?: string;
}

export abstract class UsersDao {
  abstract create(data: NewUser): Promise<User>;
  abstract findById(id: string): Promise<User | null>;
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
  ): Promise<User>;
  /** Active administrators other than `excludedId`. */
  abstract countActiveAdmins(excludedId: string): Promise<number>;
  /** Closes every open session of the user. */
  abstract revokeSessions(userId: string): Promise<void>;
}
