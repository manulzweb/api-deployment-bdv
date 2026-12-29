import { Injectable } from '@nestjs/common';
import type { Page } from '../../src/common/dto/page.js';
import type { PaginationQueryDto } from '../../src/common/dto/pagination-query.dto.js';
import { Role, UserStatus } from '../../src/common/enums/index.js';
import { InMemoryStore } from './in-memory-store.js';
import { toPage } from '../../src/common/utils/to-page.js';
import type { Transaction } from '../../src/common/ports/transaction-runner.js';
import type { User } from '../../src/modules/users/users.types.js';
import {
  UsersDao,
  type NewUser,
  type UserFilter,
} from '../../src/modules/users/dao/users.dao.js';

/** DAO for unit tests: no database and no better-auth. */
@Injectable()
export class InMemoryUsersDao extends UsersDao {
  private readonly store = new InMemoryStore<User>();
  readonly revokedSessionsOf: string[] = [];
  /** Tail of the work queued by withAdminsLocked, which runs one at a time. */
  private adminLock: Promise<unknown> = Promise.resolve();

  async create(data: NewUser): Promise<User> {
    return this.store.insert(data);
  }

  async findById(id: string): Promise<User | null> {
    return this.store.find((user) => user.id === id);
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.store.find(
      (user) => user.email.toLowerCase() === email.toLowerCase(),
    );
  }

  async findAll(
    { staffOnly, role, status, iesId, search }: UserFilter,
    pagination: PaginationQueryDto,
  ): Promise<Page<User>> {
    const text = search?.toLowerCase() ?? '';
    const matches = this.store
      .filter(
        (user) =>
          (!staffOnly || user.role !== Role.STUDENT) &&
          (role === undefined || user.role === role) &&
          (status === undefined || user.status === status) &&
          (iesId === undefined || user.iesId === iesId) &&
          [user.name, user.email].some((value) =>
            value.toLowerCase().includes(text),
          ),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
    const start = (pagination.page - 1) * pagination.limit;
    return toPage(
      matches.slice(start, start + pagination.limit),
      matches.length,
      pagination,
    );
  }

  async update(
    id: string,
    changes: Partial<Omit<NewUser, 'email' | 'studentId'>>,
  ): Promise<User> {
    return this.store.update(id, changes);
  }

  async countActiveAdmins(excludedId: string): Promise<number> {
    return this.store.filter(
      (user) =>
        user.id !== excludedId &&
        user.role === Role.ADMIN &&
        user.status === UserStatus.ACTIVE,
    ).length;
  }

  async revokeSessions(userId: string): Promise<void> {
    this.revokedSessionsOf.push(userId);
  }

  /** Runs one `work` at a time, as the row locks of the database do. */
  withAdminsLocked<T>(
    _id: string,
    work: (tx: Transaction) => Promise<T>,
  ): Promise<T> {
    const run = this.adminLock.then(() => work(undefined));
    this.adminLock = run.catch(() => undefined);
    return run;
  }
}
