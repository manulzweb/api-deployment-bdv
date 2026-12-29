import { Inject, Injectable } from '@nestjs/common';
import type { Where } from 'better-auth';
import type { Page } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import { Role, UserStatus } from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { transactionClient } from '../../../database/transaction-client.js';
import { toPage } from '../../../common/utils/to-page.js';
import type { BetterAuth } from '../../auth/config/better-auth.config.js';
import { BETTER_AUTH } from '../../auth/constants/auth.tokens.js';
import type { User } from '../users.types.js';
import { UsersDao, type NewUser, type UserFilter } from './users.dao.js';

/** `user` row with the extra fields defined in better-auth.config.ts. */
export interface UserRow {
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
 * DATA LAYER: creates and searches the accounts through better-auth. The
 * changes of an account go through Prisma instead, because better-auth opens
 * its transactions on its own pool and the audit entry could not join them.
 * It never touches the `account` table: passwords are not visible here.
 */
@Injectable()
export class BetterAuthUsersDao extends UsersDao {
  constructor(
    @Inject(BETTER_AUTH) protected readonly auth: BetterAuth,
    private readonly prisma: PrismaService,
  ) {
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

  async findById(id: string, tx?: Transaction): Promise<User | null> {
    const row = await transactionClient(this.prisma, tx).user.findUnique({
      where: { id },
    });
    return row ? toUser(row) : null;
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
    const { adapter, internalAdapter } = await this.auth.$context;
    const where = toWhere({
      ...filter,
      search: toLiteralTerm(filter.search, adapter.id),
    });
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
    tx?: Transaction,
  ): Promise<User> {
    const row = await transactionClient(this.prisma, tx).user.update({
      where: { id },
      data: changes,
    });
    return toUser(row);
  }

  countActiveAdmins(excludedId: string, tx?: Transaction): Promise<number> {
    return transactionClient(this.prisma, tx).user.count({
      where: {
        role: Role.ADMIN,
        status: UserStatus.ACTIVE,
        id: { not: excludedId },
      },
    });
  }

  async revokeSessions(userId: string, tx?: Transaction): Promise<void> {
    await transactionClient(this.prisma, tx).session.deleteMany({
      where: { userId },
    });
  }

  withAdminsLocked<T>(
    id: string,
    work: (tx: Transaction) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      // Always in the same order, so two changes never wait for each other.
      await tx.$queryRaw`
        SELECT id FROM public."user"
         WHERE id = ${id}
            OR (role = ${Role.ADMIN} AND status = ${UserStatus.ACTIVE})
         ORDER BY id
           FOR UPDATE`;
      return work(tx);
    });
  }
}

/**
 * The SQL adapters put the term inside a LIKE pattern as it comes, so `%` and
 * `_` must be escaped to be searched for. The in-memory one compares text.
 */
function toLiteralTerm(
  term: string | undefined,
  adapterId: string,
): string | undefined {
  return adapterId === 'memory' ? term : term?.replace(/[\\%_]/g, '\\$&');
}

/**
 * The text search comes first: adapters either chain the connectors left to
 * right ((name OR email) AND role ...) or group them (AND(role ..., OR(name,
 * email))), and this order means the same in both.
 */
function toWhere({
  staffOnly,
  role,
  status,
  iesId,
  search,
}: UserFilter): Where[] {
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
  if (staffOnly)
    where.push({ field: 'role', operator: 'ne', value: Role.STUDENT });
  if (role) where.push({ field: 'role', value: role });
  if (status) where.push({ field: 'status', value: status });
  if (iesId) where.push({ field: 'iesId', value: iesId });
  return where;
}

/** Edge of the system: the row is trusted to hold a known role and status. */
export function toUser(row: UserRow): User {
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
