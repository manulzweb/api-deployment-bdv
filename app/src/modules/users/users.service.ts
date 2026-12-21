import { AuthContextCache } from '../../common/ports/auth-context-cache.js';
import { NoAuthContextCache } from '../../common/utils/pass-through-caches.js';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { AuthUser } from '../../common/decorators/index.js';
import type { Page } from '../../common/dto/page.js';
import { IesStatus, Role, UserStatus } from '../../common/enums/index.js';
import type { Transaction } from '../../common/ports/transaction-runner.js';
import { IesService } from '../ies/ies.service.js';
import { AccountInvitation } from './account-invitation.js';
import { UsersDao, type NewUser } from './dao/users.dao.js';
import type { CreateUserDto } from './dto/create-user.dto.js';
import type { UpdateUserDto } from './dto/update-user.dto.js';
import type { UserQueryDto } from './dto/user-query.dto.js';
import {
  assertAnotherActiveAdmin,
  assertCoherentScope,
  assertNotSelf,
} from './rules/user-rules.js';
import type { User } from './users.types.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly users: UsersDao,
    private readonly ies: IesService,
    private readonly invitation: AccountInvitation,
    @Optional()
    private readonly sessions: AuthContextCache = new NoAuthContextCache(),
  ) {}

  /** Creates an active account without a password and emails the setup link. */
  async create(dto: CreateUserDto, actor: AuthUser): Promise<User> {
    const iesId = dto.iesId ?? null;
    assertCoherentScope(dto.role, iesId);
    if (iesId) await this.assertIesIsUsable(iesId, actor);
    await this.assertEmailIsAvailable(dto.email);

    const created = await this.insert({
      email: dto.email,
      name: dto.name,
      role: dto.role,
      status: UserStatus.ACTIVE,
      iesId,
      studentId: null,
    });
    await this.invitation.send(created);
    return created;
  }

  async findAll(query: UserQueryDto): Promise<Page<User>> {
    const { page, limit, ...filter } = query;
    return this.users.findAll(filter, { page, limit });
  }

  findOne(id: string): Promise<User> {
    return this.getById(id);
  }

  /** Changes the name, the role or the IES of a Secretariat or operator account. */
  async update(id: string, dto: UpdateUserDto, actor: AuthUser): Promise<User> {
    await this.sessions.changing(id);
    // Only a role change can take the last administrator away.
    if (dto.role === undefined) return this.applyUpdate(id, dto, actor);
    return this.users.withAdminsLocked((tx) =>
      this.applyUpdate(id, dto, actor, tx),
    );
  }

  /** Moves the account to `status`, with the rules of each direction. */
  async changeStatus(
    id: string,
    status: UserStatus,
    actor: AuthUser,
  ): Promise<User> {
    await this.sessions.changing(id);
    switch (status) {
      case UserStatus.ACTIVE:
        return this.activate(id, actor);
      case UserStatus.INACTIVE:
        return this.deactivate(id, actor);
    }
  }

  /** Blocks the account and closes its open sessions. */
  deactivate(id: string, actor: AuthUser): Promise<User> {
    return this.users.withAdminsLocked(async (tx) => {
      const current = await this.getById(id, tx);
      assertNotSelf(actor.id, id);
      if (current.status === UserStatus.INACTIVE) {
        throw new ConflictException('The account is already inactive.');
      }
      await this.assertCanLoseAdminAccess(current, tx);

      const updated = await this.users.update(
        id,
        { status: UserStatus.INACTIVE },
        tx,
      );
      await this.users.revokeSessions(id, tx);
      return updated;
    });
  }

  /** Unblocks the account. Its IES, if it has one, must still be usable. */
  async activate(id: string, actor: AuthUser): Promise<User> {
    const current = await this.getById(id);
    if (current.status === UserStatus.ACTIVE) {
      throw new ConflictException('The account is already active.');
    }
    if (current.iesId) await this.assertIesIsUsable(current.iesId, actor);
    return this.users.update(id, { status: UserStatus.ACTIVE });
  }

  private async applyUpdate(
    id: string,
    dto: UpdateUserDto,
    actor: AuthUser,
    tx?: Transaction,
  ): Promise<User> {
    const current = await this.getById(id, tx);
    if (current.role === Role.STUDENT) {
      throw new ConflictException(
        'Student accounts are managed with their beneficiary record.',
      );
    }

    const role = dto.role ?? current.role;
    const iesId = this.nextIesId(current, dto, role);
    assertCoherentScope(role, iesId);
    if (iesId && iesId !== current.iesId) {
      await this.assertIesIsUsable(iesId, actor);
    }
    if (role !== current.role) {
      assertNotSelf(actor.id, current.id);
      await this.assertCanLoseAdminAccess(current, tx);
    }

    // `dto.role`, not `role`: without the lock, writing back the role read
    // above could undo a concurrent promotion.
    return this.users.update(id, { name: dto.name, role: dto.role, iesId }, tx);
  }

  /** Another request may take the email between the check and the insert. */
  private async insert(data: NewUser): Promise<User> {
    try {
      return await this.users.create(data);
    } catch (error) {
      await this.assertEmailIsAvailable(data.email); // 409 when that happened
      throw error;
    }
  }

  /** Moving away from IES_OPERATOR drops the IES unless the body says otherwise. */
  private nextIesId(
    current: User,
    dto: UpdateUserDto,
    role: Role,
  ): string | null {
    if (dto.iesId !== undefined) return dto.iesId;
    return role === Role.IES_OPERATOR ? current.iesId : null;
  }

  /** Call it inside withAdminsLocked, so that the count cannot go stale. */
  private async assertCanLoseAdminAccess(
    current: User,
    tx: Transaction,
  ): Promise<void> {
    const isActiveAdmin =
      current.role === Role.ADMIN && current.status === UserStatus.ACTIVE;
    if (!isActiveAdmin) return;
    assertAnotherActiveAdmin(
      await this.users.countActiveAdmins(current.id, tx),
    );
  }

  private async getById(id: string, tx?: Transaction): Promise<User> {
    const user = await this.users.findById(id, tx);
    if (!user) throw new NotFoundException(`User "${id}" does not exist.`);
    return user;
  }

  private async assertEmailIsAvailable(email: string): Promise<void> {
    if (await this.users.findByEmail(email)) {
      throw new ConflictException(`The email "${email}" is already in use.`);
    }
  }

  private async assertIesIsUsable(
    iesId: string,
    actor: AuthUser,
  ): Promise<void> {
    const ies = await this.ies.findOne(iesId, actor).catch((error: unknown) => {
      if (error instanceof NotFoundException) {
        throw new BadRequestException(`IES "${iesId}" does not exist.`);
      }
      throw error;
    });
    if (ies.status === IesStatus.INACTIVE) {
      throw new BadRequestException(`IES "${iesId}" is inactive.`);
    }
  }
}
