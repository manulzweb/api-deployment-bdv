import { Injectable, Logger } from '@nestjs/common';
import { describeError } from '../../../common/utils/error-details.js';
import { AccountInvitation } from '../../users/account-invitation.js';
import {
  StudentAccountDao,
  type StudentAccount,
} from '../dao/student-account.dao.js';
import { isSameEmail } from '../rules/same-email.js';
import { TaskQueue } from '../task-queue.js';

const INVITATIONS_AT_ONCE = 2;

/** Sends students the link to choose their first password. */
@Injectable()
export class StudentInvitations {
  private readonly logger = new Logger(StudentInvitations.name);
  /**
   * Invitations hold a database connection while they send: two at a time,
   * so a bulk import cannot take the pool from the registrations.
   */
  private readonly queue = new TaskQueue(INVITATIONS_AT_ONCE);

  constructor(
    private readonly studentAccounts: StudentAccountDao,
    private readonly invitation: AccountInvitation,
  ) {}

  /**
   * Sends the invitation only while `account.email` is still the address of
   * the account, holding the account lock: an email change made before skips
   * this invitation (that change sends its own), and one made during waits
   * and then revokes the link created here. The old address never keeps a
   * working link. Never throws.
   */
  async sendAtCurrentEmail(account: StudentAccount): Promise<void> {
    try {
      await this.queue.run(() =>
        this.studentAccounts.withLockedAccount(account.id, async (current) => {
          if (!current || current.hasPassword) return;
          if (!isSameEmail(current.email, account.email)) return;
          await this.invitation.send(current);
        }),
      );
    } catch (error) {
      // Like the invitation itself: the student can still ask for a link.
      this.logger.error(`Account invitation failed: ${describeError(error)}`);
    }
  }
}
