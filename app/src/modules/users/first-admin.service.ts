import { ConflictException, Injectable } from '@nestjs/common';
import { Role, UserStatus } from '../../common/enums/index.js';
import { AuditLogger } from '../../common/ports/audit-logger.js';
import { TransactionRunner } from '../../common/ports/transaction-runner.js';
import { AccountInvitation } from './account-invitation.js';
import { UsersDao } from './dao/users.dao.js';
import type { CreateUserDto } from './dto/create-user.dto.js';
import type { User } from './users.types.js';

/** Same entity name as the audit rows of the users API. */
const AUDIT_ENTITY = 'User';

export interface FirstAdminResult {
  /** False when the account was there and only its link was sent again. */
  created: boolean;
  /** False when the email could not be sent: run the command again. */
  invited: boolean;
}

/**
 * Creates the administrator of a new installation, where nobody can sign in
 * yet to create the others. It only works while there is no other active one.
 */
@Injectable()
export class FirstAdminService {
  constructor(
    private readonly users: UsersDao,
    private readonly invitation: AccountInvitation,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogger,
  ) {}

  /** Running it again with the same email sends a new link to that account. */
  async create({
    email,
    name,
  }: Pick<CreateUserDto, 'email' | 'name'>): Promise<FirstAdminResult> {
    const existing = await this.users.findByEmail(email);
    if ((await this.users.countActiveAdmins(existing?.id ?? '')) > 0) {
      throw new ConflictException(
        'There is already an active administrator. Create the account from the application.',
      );
    }
    if (existing) {
      assertActiveAdmin(existing);
      return { created: false, invited: await this.invitation.send(existing) };
    }

    const admin = await this.insert(email, name);
    return { created: true, invited: await this.invitation.send(admin) };
  }

  /** No user acts here, so the audit row has no author. */
  private async insert(email: string, name: string): Promise<User> {
    const admin = await this.users.create({
      email,
      name,
      role: Role.ADMIN,
      status: UserStatus.ACTIVE,
      iesId: null,
      studentId: null,
    });
    await this.transactions.run((tx) =>
      this.audit.record(
        {
          userId: null,
          action: 'CREATE',
          entity: AUDIT_ENTITY,
          entityId: admin.id,
          newValue: { role: admin.role, status: admin.status },
          reason: 'First administrator, created from the command line.',
        },
        tx,
      ),
    );
    return admin;
  }
}

function assertActiveAdmin(user: User): void {
  if (user.role === Role.ADMIN && user.status === UserStatus.ACTIVE) return;
  throw new ConflictException(
    'That email belongs to an account that is not an active administrator.',
  );
}
