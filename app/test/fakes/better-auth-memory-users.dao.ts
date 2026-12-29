import { Inject, Injectable } from '@nestjs/common';
import type { DBTransactionAdapter, Where } from 'better-auth';
import { Role, UserStatus } from '../../src/common/enums/index.js';
import type { Transaction } from '../../src/common/ports/transaction-runner.js';
import type { PrismaService } from '../../src/database/prisma.service.js';
import type { BetterAuth } from '../../src/modules/auth/config/better-auth.config.js';
import { BETTER_AUTH } from '../../src/modules/auth/constants/auth.tokens.js';
import {
  BetterAuthUsersDao,
  toUser,
  type UserRow,
} from '../../src/modules/users/dao/better-auth-users.dao.js';
import type { NewUser } from '../../src/modules/users/dao/users.dao.js';
import type { User } from '../../src/modules/users/users.types.js';

/** What the DAO uses of a better-auth adapter, plain or in a transaction. */
type UserTables = Pick<
  DBTransactionAdapter,
  'findOne' | 'update' | 'count' | 'deleteMany'
>;

const USER_MODEL = 'user';
const ACTIVE_ADMINS: Where[] = [
  { field: 'role', value: Role.ADMIN },
  { field: 'status', value: UserStatus.ACTIVE },
];

/**
 * The users of an e2e test, which live in the memory adapter of better-auth:
 * the methods that production runs on Prisma go through that adapter.
 */
@Injectable()
export class BetterAuthMemoryUsersDao extends BetterAuthUsersDao {
  constructor(@Inject(BETTER_AUTH) auth: BetterAuth) {
    super(auth, {} as PrismaService);
  }

  override async findById(id: string, tx?: Transaction): Promise<User | null> {
    const row = await (
      await this.db(tx)
    ).findOne<UserRow>({
      model: USER_MODEL,
      where: [{ field: 'id', value: id }],
    });
    return row ? toUser(row) : null;
  }

  override async update(
    id: string,
    changes: Partial<Omit<NewUser, 'email' | 'studentId'>>,
    tx?: Transaction,
  ): Promise<User> {
    const row = await (
      await this.db(tx)
    ).update<UserRow>({
      model: USER_MODEL,
      where: [{ field: 'id', value: id }],
      update: changes,
    });
    if (!row) throw new Error(`User "${id}" vanished during the update.`);
    return toUser(row);
  }

  override async countActiveAdmins(
    excludedId: string,
    tx?: Transaction,
  ): Promise<number> {
    return (await this.db(tx)).count({
      model: USER_MODEL,
      where: [
        ...ACTIVE_ADMINS,
        { field: 'id', operator: 'ne', value: excludedId },
      ],
    });
  }

  override async revokeSessions(
    userId: string,
    tx?: Transaction,
  ): Promise<void> {
    await (
      await this.db(tx)
    ).deleteMany({
      model: 'session',
      where: [{ field: 'userId', value: userId }],
    });
  }

  override async withAdminsLocked<T>(
    _id: string,
    work: (tx: Transaction) => Promise<T>,
  ): Promise<T> {
    return (await this.auth.$context).adapter.transaction(work);
  }

  /** The transaction adapter given by withAdminsLocked, or the plain one. */
  private async db(tx?: Transaction): Promise<UserTables> {
    if (tx) return tx as UserTables;
    return (await this.auth.$context).adapter;
  }
}
