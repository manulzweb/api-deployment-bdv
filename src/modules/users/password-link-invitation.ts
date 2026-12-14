import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { describeError } from '../../common/utils/error-details.js';
import { stripTrailingSlashes } from '../../common/utils/strip-trailing-slashes.js';
import type { BetterAuth } from '../auth/config/better-auth.config.js';
import { BETTER_AUTH } from '../auth/constants/auth.tokens.js';
import { AccountInvitation } from './account-invitation.js';

/**
 * Sends the same single-use link as the password recovery (HU-24). If the
 * email fails, the user can still ask for a new link with `forgot-password`.
 */
@Injectable()
export class PasswordLinkInvitation extends AccountInvitation {
  private readonly logger = new Logger(PasswordLinkInvitation.name);

  constructor(
    @Inject(BETTER_AUTH) private readonly auth: BetterAuth,
    private readonly config: ConfigService,
  ) {
    super();
  }

  async send(email: string): Promise<void> {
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
      this.logger.error(`Account invitation failed: ${describeError(error)}`);
    }
  }
}
