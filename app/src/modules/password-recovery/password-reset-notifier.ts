import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { PasswordResetHooks } from '../auth/config/password-reset-hooks.js';
import { describeError } from '../../common/utils/error-details.js';
import { AuditAction } from '../../generated/prisma/enums.js';
import { MailService } from '../mail/mail.service.js';

/**
 * Sends the recovery email and audits completed resets for Better Auth. The
 * logs never include the recipient, the link or the token.
 */
@Injectable()
export class PasswordResetNotifier implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PasswordResetNotifier.name);
  private readonly pending = new Set<Promise<void>>();

  constructor(
    private readonly hooks: PasswordResetHooks,
    private readonly mail: MailService,
    private readonly audit: AuditService,
  ) {}

  /** Waits for the emails still being sent (shutdown and tests). */
  async flush(): Promise<void> {
    await Promise.all(this.pending);
  }

  async onModuleDestroy(): Promise<void> {
    await this.flush();
  }

  onModuleInit(): void {
    this.hooks.register({
      sendResetPassword: ({ user, url }) => {
        // Not awaited: the response must not depend on SMTP latency, so it
        // takes the same time whether or not the account exists.
        const delivery = this.deliver(user.email, user.name, url);
        this.pending.add(delivery);
        void delivery.finally(() => this.pending.delete(delivery));
        return Promise.resolve();
      },
      onPasswordReset: async ({ user }) => {
        try {
          await this.audit.record({
            userId: user.id,
            userRole: user.role,
            action: AuditAction.UPDATE,
            entity: 'User',
            entityId: user.id,
            reason: 'Password reset',
            newValue: { event: 'password_reset' },
          });
        } catch (error) {
          // The password has already changed: a failed audit must not undo it.
          this.logger.error(
            `Failed to audit the password reset: ${describeError(error)}`,
          );
        }
      },
    });
  }

  /** Never rejects: a failure is logged and the response stays the same. */
  private async deliver(
    email: string,
    name: string,
    url: string,
  ): Promise<void> {
    try {
      await this.mail.sendPasswordRecoveryEmail(email, name, url);
      this.logger.log('Password recovery email sent.');
    } catch (error) {
      this.logger.error(
        `Failed to send the password recovery email: ${describeError(error)}`,
      );
    }
  }
}
