import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { MailService } from '../mail/mail.service.js';
import { AuditService } from '../modules/audit/audit.service.js';
import { AuditAction } from '../generated/prisma/enums.js';
import { describeError } from '../common/logging/error-details.js';
import { registerPasswordResetCallbacks } from './config/better-auth.config.js';

/**
 * Bridge between the Better Auth instance (created outside NestJS) and the
 * application services: on startup it registers the callbacks that use
 * `MailService` (institutional email) and `AuditService` (audit_logs entry,
 * with no passwords or tokens).
 *
 * HU-24 defines these callbacks; HU-23 provides the instance mounted at
 * `/api/auth/*`. Keeping them centralized here lets both flows coexist without
 * duplicating tokens or tables.
 */
@Injectable()
export class AuthBridgeService implements OnModuleInit {
  private readonly logger = new Logger(AuthBridgeService.name);

  constructor(
    private readonly mailService: MailService,
    private readonly auditService: AuditService,
  ) {}

  onModuleInit(): void {
    registerPasswordResetCallbacks({
      sendResetPassword: async ({ user, url }) => {
        try {
          await this.mailService.sendPasswordRecoveryEmail(
            user.email,
            user.name,
            url,
          );
          // Never log the recipient, the URL or the token.
          this.logger.log('Password recovery email sent.');
        } catch (error) {
          // Swallow the error on purpose: the token was already created and the
          // HTTP response must stay generic (anti-enumeration). Logging it here
          // keeps e-mails/URLs/tokens out of the logs; rethrowing would let
          // Better Auth log the raw error, which may contain the recipient.
          this.logger.error(
            `Failed to send the password recovery email: ${describeError(error)}`,
          );
        }
      },
      onPasswordReset: async ({ user }) => {
        try {
          await this.auditService.record({
            userId: user.id,
            userRole: 'USER',
            action: AuditAction.UPDATE,
            entity: 'AppUser',
            entityId: user.id,
            reason: 'Password reset (Better Auth)',
            newValue: { event: 'password_reset' },
          });
        } catch (error) {
          // Audit must not break the password reset that was already applied.
          this.logger.error(
            `Failed to record the password reset in the audit log: ${describeError(error)}`,
          );
        }
      },
    });

    this.logger.log('Password reset callbacks registered.');
  }
}
