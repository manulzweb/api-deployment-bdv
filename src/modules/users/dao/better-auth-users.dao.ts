import { Inject, Injectable } from '@nestjs/common';
import type { Where } from 'better-auth';
import type { Page } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import { Role, UserStatus } from '../../../common/enums/index.js';
import { toPage } from '../../../common/utils/to-page.js';
import type { BetterAuth } from '../../auth/config/better-auth.config.js';
import { BETTER_AUTH } from '../../auth/constants/auth.tokens.js';
import type { User } from '../users.types.js';
import { UsersDao, type NewUser, type UserFilter } from './users.dao.js';

/** `user` row with the extra fields defined in better-auth.config.ts. */
interface UserRow {
  id: string;
  email: string;
  name: string;
  role?: unknown;
  status?: unknown;
  iesId?: string | null;
  studentId?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * DATA LAYER: reads and writes the `user` table through the better-auth
 * adapter, so it works the same with pg, Prisma or the in-memory adapter.
 * It never touches the `account` table: passwords are not visible here.
 */
@Injectable()
export class BetterAuthUsersDao extends UsersDao {
  constructor(@Inject(BETTER_AUTH) private readonly auth: BetterAuth) {
    super();
  }

  async create(data: NewUser): Promise<User> {
    const { internalAdapter } = await this.auth.$context;
    const row = await internalAdapter.createUser(
      { ...data, emailVerified: false },
      { method: 'admin' },
    );
    return toUser(row as UserRow);
  }

  async findById(id: string): Promise<User | null> {
    const { internalAdapter } = await this.auth.$context;
    const row = await internalAdapter.findUserById(id);
    return row ? toUser(row as UserRow) : null;
  }

  async findByEmail(email: string): Promise<User | null> {
    const { internalAdapter } = await this.auth.$context;
    const found = await internalAdapter.findUserByEmail(email.toLowerCase());
    return found ? toUser(found.user as UserRow) : null;
  }

  async findAll(
    filter: UserFilter,
    pagination: PaginationQueryDto,
  ): Promise<Page<User>> {
    const { internalAdapter } = await this.auth.$context;
    const where = toWhere(filter);
    const [rows, total] = await Promise.all([
      internalAdapter.listUsers(
        pagination.limit,
        (pagination.page - 1) * pagination.limit,
        { field: 'name', direction: 'asc' },
        where,
      ),
      internalAdapter.countTotalUsers(where),
    ]);
    return toPage(
      (rows as UserRow[]).map((row) => toUser(row)),
      total,
      pagination,
    );
  }

  async update(
    id: string,
    changes: Partial<Omit<NewUser, 'email' | 'studentId'>>,
  ): Promise<User> {
    const { internalAdapter } = await this.auth.$context;
    const row = await internalAdapter.updateUser(id, changes);
    return toUser(row as UserRow);
  }

  async countActiveAdmins(excludedId: string): Promise<number> {
    const { internalAdapter } = await this.auth.$context;
    return internalAdapter.countTotalUsers([
      { field: 'role', value: Role.ADMIN },
      { field: 'status', value: UserStatus.ACTIVE },
      { field: 'id', operator: 'ne', value: excludedId },
    ]);
  }

  async revokeSessions(userId: string): Promise<void> {
    const { internalAdapter } = await this.auth.$context;
    await internalAdapter.deleteUserSessions(userId);
  }
}

/**
 * The text search comes first: adapters either chain the connectors left to
 * right ((name OR email) AND role ...) or group them (AND(role ..., OR(name,
 * email))), and this order means the same in both.
 */
function toWhere({ role, status, iesId, search }: UserFilter): Where[] {
  const where: Where[] = [];
  if (search) {
    for (const field of ['name', 'email']) {
      where.push({
        field,
        value: search,
        operator: 'contains',
        mode: 'insensitive',
        connector: 'OR',
      });
    }
  }
  if (role) where.push({ field: 'role', value: role });
  if (status) where.push({ field: 'status', value: status });
  if (iesId) where.push({ field: 'iesId', value: iesId });
  return where;
}

/** Edge of the system: the row is trusted to hold a known role and status. */
function toUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role as Role,
    status: row.status as UserStatus,
    iesId: row.iesId ?? null,
    studentId: row.studentId ?? null,
    createdAt: new Date(row.createdAt),
    updatedAt: new Date(row.updatedAt),
  };
}
