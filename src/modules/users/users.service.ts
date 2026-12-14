import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../common/decorators/index.js';
import type { Page } from '../../common/dto/page.js';
import { IesStatus, Role, UserStatus } from '../../common/enums/index.js';
import { IesService } from '../ies/ies.service.js';
import { AccountInvitation } from './account-invitation.js';
import { UsersDao } from './dao/users.dao.js';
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
  ) {}

  /** Creates an active account without a password and emails the setup link. */
  async create(dto: CreateUserDto, actor: AuthUser): Promise<User> {
    const iesId = dto.iesId ?? null;
    assertCoherentScope(dto.role, iesId);
    if (iesId) await this.assertIesIsUsable(iesId, actor);
    await this.assertEmailIsAvailable(dto.email);

    const created = await this.users.create({
      email: dto.email,
      name: dto.name,
      role: dto.role,
      status: UserStatus.ACTIVE,
      iesId,
      studentId: null,
    });
    await this.invitation.send(created.email);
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
    const current = await this.getById(id);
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
    if (role !== current.role)
      await this.assertCanLoseAdminRole(current, actor);

    return this.users.update(id, { name: dto.name, role, iesId });
  }

  /** Blocks the account and closes its open sessions. */
  async deactivate(id: string, actor: AuthUser): Promise<User> {
    const current = await this.getById(id);
    assertNotSelf(actor.id, id);
    if (current.status === UserStatus.INACTIVE) {
      throw new ConflictException('The account is already inactive.');
    }
    await this.assertCanLoseAdminAccess(current);

    const updated = await this.users.update(id, {
      status: UserStatus.INACTIVE,
    });
    await this.users.revokeSessions(id);
    return updated;
  }

  async activate(id: string): Promise<User> {
    const current = await this.getById(id);
    if (current.status === UserStatus.ACTIVE) {
      throw new ConflictException('The account is already active.');
    }
    return this.users.update(id, { status: UserStatus.ACTIVE });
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

  private async assertCanLoseAdminRole(
    current: User,
    actor: AuthUser,
  ): Promise<void> {
    assertNotSelf(actor.id, current.id);
    await this.assertCanLoseAdminAccess(current);
  }

  private async assertCanLoseAdminAccess(current: User): Promise<void> {
    const isActiveAdmin =
      current.role === Role.ADMIN && current.status === UserStatus.ACTIVE;
    if (!isActiveAdmin) return;
    assertAnotherActiveAdmin(await this.users.countActiveAdmins(current.id));
  }

  private async getById(id: string): Promise<User> {
    const user = await this.users.findById(id);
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
