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
import { AuditLogger } from '../../common/ports/audit-logger.js';
import type { Transaction } from '../../common/ports/transaction-runner.js';
import { describeChange } from '../../common/utils/audited-request.js';
import { IesService } from '../ies/ies.service.js';
import { AccountInvitation } from './account-invitation.js';
import { UsersDao, type NewUser } from './dao/users.dao.js';
import type { CreateUserDto } from './dto/create-user.dto.js';
import type {
  ChangeUserStatusDto,
  UpdateUserDto,
} from './dto/update-user.dto.js';
import type { UserQueryDto } from './dto/user-query.dto.js';
import {
  assertAnotherActiveAdmin,
  assertCoherentScope,
  assertNotSelf,
} from './rules/user-rules.js';
import type { User } from './users.types.js';

const AUDIT_ENTITY = 'User';

/** Who asks for a change of an account, and from where. */
export interface UserChangeAuthor {
  actor: AuthUser;
  sourceIp: string | null;
}

/** A change of an account, as the audit log keeps it. */
interface UserChange {
  action: 'UPDATE' | 'STATUS_CHANGE';
  dto: UpdateUserDto | ChangeUserStatusDto;
  before: User;
  after: User;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly users: UsersDao,
    private readonly ies: IesService,
    private readonly invitation: AccountInvitation,
    private readonly audit: AuditLogger,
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

  /**
   * Changes the name, the role or the IES of a Secretariat or operator account.
   * The change and its audit entry are saved together or not at all.
   */
  async update(
    id: string,
    dto: UpdateUserDto,
    author: UserChangeAuthor,
  ): Promise<User> {
    await this.sessions.changing(id);
    return this.users.withAdminsLocked(id, async (tx) => {
      const before = await this.getById(id, tx);
      const after = await this.applyUpdate(before, dto, author.actor, tx);
      await this.record({ action: 'UPDATE', dto, before, after }, author, tx);
      return after;
    });
  }

  /**
   * Moves the account to the status of `dto`, with the rules of each
   * direction and its audit entry in the same transaction.
   */
  async changeStatus(
    id: string,
    dto: ChangeUserStatusDto,
    author: UserChangeAuthor,
  ): Promise<User> {
    await this.sessions.changing(id);
    return this.users.withAdminsLocked(id, async (tx) => {
      const before = await this.getById(id, tx);
      const after =
        dto.status === UserStatus.ACTIVE
          ? await this.activate(before, author.actor, tx)
          : await this.deactivate(before, author.actor, tx);
      await this.record(
        { action: 'STATUS_CHANGE', dto, before, after },
        author,
        tx,
      );
      return after;
    });
  }

  /** Blocks the account and closes its open sessions. */
  private async deactivate(
    current: User,
    actor: AuthUser,
    tx: Transaction,
  ): Promise<User> {
    assertNotSelf(actor.id, current.id);
    if (current.status === UserStatus.INACTIVE) {
      throw new ConflictException('The account is already inactive.');
    }
    await this.assertCanLoseAdminAccess(current, tx);

    const updated = await this.users.update(
      current.id,
      { status: UserStatus.INACTIVE },
      tx,
    );
    await this.users.revokeSessions(current.id, tx);
    return updated;
  }

  /** Unblocks the account. Its IES, if it has one, must still be usable. */
  private async activate(
    current: User,
    actor: AuthUser,
    tx: Transaction,
  ): Promise<User> {
    if (current.status === UserStatus.ACTIVE) {
      throw new ConflictException('The account is already active.');
    }
    if (current.iesId) await this.assertIesIsUsable(current.iesId, actor);
    return this.users.update(current.id, { status: UserStatus.ACTIVE }, tx);
  }

  private record(
    { action, dto, before, after }: UserChange,
    { actor, sourceIp }: UserChangeAuthor,
    tx: Transaction,
  ): Promise<void> {
    return this.audit.record(
      {
        userId: actor.id,
        action,
        entity: AUDIT_ENTITY,
        entityId: before.id,
        oldValue: before,
        newValue: describeChange(dto, after) ?? {},
        reason: dto.reason,
        sourceIp,
      },
      tx,
    );
  }

  private async applyUpdate(
    current: User,
    dto: UpdateUserDto,
    actor: AuthUser,
    tx: Transaction,
  ): Promise<User> {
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

    return this.users.update(
      current.id,
      { name: dto.name, role: dto.role, iesId },
      tx,
    );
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
