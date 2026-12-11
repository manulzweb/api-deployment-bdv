import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { describeError } from '../../common/logging/error-details.js';
import type { BetterAuth } from '../../auth/config/better-auth.config.js';
import { BETTER_AUTH } from '../../auth/constants/auth.tokens.js';

/**
 * HU-24 — Password recovery.
 *
 * This service does NOT implement a second token system: it delegates to the
 * HU-23 Better Auth instance (single source of truth), which already stores a
 * single-use token in the `verification` table, valid for 15 minutes, with a
 * generic anti-enumeration response. Here we only expose the HU-24 contract
 * (`/auth/forgot-password` and `/auth/reset-password`) and normalize the
 * response for the frontend.
 */
@Injectable()
export class PasswordRecoveryService {
  private readonly logger = new Logger(PasswordRecoveryService.name);

  private static readonly GENERIC_MESSAGE =
    'Si el correo está registrado en el sistema, recibirás un enlace de recuperación.';

  constructor(@Inject(BETTER_AUTH) private readonly auth: BetterAuth) {}

  async requestPasswordReset(email: string): Promise<{ message: string }> {
    const normalizedEmail = email.trim().toLowerCase();
    // Uses the environment FRONTEND_URL (never the Origin header) to avoid
    // Host Header Injection when building the recovery link.
    const frontendUrl = (
      process.env.FRONTEND_URL ?? 'http://localhost:5173'
    ).replace(/\/+$/, '');

    try {
      await this.auth.api.requestPasswordReset({
        body: {
          email: normalizedEmail,
          redirectTo: `${frontendUrl}/reset-password`,
        },
      });
    } catch (error) {
      // Anti-enumeration: the client always receives the same 200, whether or
      // not the email exists, and even if sending the message fails. The email
      // is never logged. SMTP errors from the Better Auth callback are logged
      // by AuthBridgeService.
      this.logger.error(
        `Password reset request failed: ${describeError(error)}`,
      );
    }

    return { message: PasswordRecoveryService.GENERIC_MESSAGE };
  }

  async resetPassword(
    token: string,
    newPassword: string,
  ): Promise<{ message: string }> {
    try {
      await this.auth.api.resetPassword({
        body: { token, newPassword },
      });
    } catch {
      // Generic message: it does not reveal whether the token is missing, expired or already used.
      throw new BadRequestException(
        'El enlace de recuperación es inválido, ya fue utilizado o ha expirado.',
      );
    }

    return { message: 'La contraseña se ha restablecido correctamente.' };
  }
}
