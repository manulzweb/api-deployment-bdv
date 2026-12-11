import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { PasswordResetHooks } from '../auth/config/password-reset-hooks.js';
import { describeError } from '../common/logging/error-details.js';
import { AuditAction } from '../generated/prisma/enums.js';
import { MailService } from '../mail/mail.service.js';

/**
 * Sends the recovery email and audits completed resets for Better Auth. The
 * logs never include the recipient, the link or the token.
 */
@Injectable()
export class PasswordResetNotifier implements OnModuleInit {
  private readonly logger = new Logger(PasswordResetNotifier.name);

  constructor(
    private readonly hooks: PasswordResetHooks,
    private readonly mail: MailService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    this.hooks.register({
      sendResetPassword: async ({ user, url }) => {
        try {
          await this.mail.sendPasswordRecoveryEmail(user.email, user.name, url);
          this.logger.log('Password recovery email sent.');
        } catch (error) {
          // Swallowed so the response stays the same whether or not the email exists.
          this.logger.error(
            `Failed to send the password recovery email: ${describeError(error)}`,
          );
        }
      },
      onPasswordReset: async ({ user }) => {
        try {
          await this.audit.record({
            userId: user.id,
            userRole: user.role,
            action: AuditAction.UPDATE,
            entity: 'User',
            entityId: user.id,
            reason: 'Restablecimiento de contraseña',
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
}
