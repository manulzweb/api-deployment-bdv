import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { BetterAuth } from '../auth/config/better-auth.config.js';
import { BETTER_AUTH } from '../auth/constants/auth.tokens.js';
import { describeError } from '../common/logging/error-details.js';
import type { RecoveryResponse } from './dto/recovery-response.dto.js';
import type { ResetPasswordDto } from './dto/reset-password.dto.js';

const GENERIC_REQUEST_MESSAGE =
  'Si el correo está registrado en el sistema, recibirás un enlace de recuperación.';
const INVALID_LINK_MESSAGE =
  'El enlace de recuperación es inválido, ya fue utilizado o ha expirado.';

/**
 * Delegates to Better Auth, which stores a single-use token valid for 15
 * minutes in the `verification` table.
 */
@Injectable()
export class PasswordRecoveryService {
  private readonly logger = new Logger(PasswordRecoveryService.name);

  constructor(
    @Inject(BETTER_AUTH) private readonly auth: BetterAuth,
    private readonly config: ConfigService,
  ) {}

  /** Always answers the same message, so it does not reveal which emails exist. */
  async requestPasswordReset(email: string): Promise<RecoveryResponse> {
    // The link uses the configured frontend, never the Origin header.
    const frontendUrl = this.config
      .get<string>('FRONTEND_URL', 'http://localhost:5173')
      .replace(/\/+$/, '');

    try {
      await this.auth.api.requestPasswordReset({
        body: { email, redirectTo: `${frontendUrl}/reset-password` },
      });
    } catch (error) {
      // The email is never logged.
      this.logger.error(
        `Password reset request failed: ${describeError(error)}`,
      );
    }
    return { message: GENERIC_REQUEST_MESSAGE };
  }

  async resetPassword({
    token,
    newPassword,
  }: ResetPasswordDto): Promise<RecoveryResponse> {
    try {
      await this.auth.api.resetPassword({ body: { token, newPassword } });
    } catch {
      // Does not reveal whether the token is missing, expired or used.
      throw new BadRequestException(INVALID_LINK_MESSAGE);
    }
    return { message: 'La contraseña se ha restablecido correctamente.' };
  }
}
