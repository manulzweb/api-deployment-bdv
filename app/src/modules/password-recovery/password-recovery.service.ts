import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { BetterAuth } from '../auth/config/better-auth.config.js';
import { BETTER_AUTH } from '../auth/constants/auth.tokens.js';
import { describeError } from '../../common/utils/error-details.js';
import { stripTrailingSlashes } from '../../common/utils/strip-trailing-slashes.js';
import type { RecoveryResponse } from './dto/recovery-response.dto.js';
import type { ResetPasswordDto } from './dto/reset-password.dto.js';

const GENERIC_REQUEST_MESSAGE =
  'If the email is registered, you will receive a recovery link.';
const INVALID_LINK_MESSAGE =
  'The recovery link is invalid, already used or expired.';

/**
 * Delegates to Better Auth, which stores a single-use token valid for
 * RESET_LINK_TTL_MINUTES in the `verification` table.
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
    const frontendUrl = stripTrailingSlashes(
      this.config.get<string>('FRONTEND_URL', 'http://localhost:5173'),
    );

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
    return { message: 'The password has been reset.' };
  }
}
