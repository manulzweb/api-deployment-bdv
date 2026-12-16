import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { generateId } from 'better-auth';
import { describeError } from '../../common/utils/error-details.js';
import { stripTrailingSlashes } from '../../common/utils/strip-trailing-slashes.js';
import { INVITATION_LINK_TTL_HOURS } from '../../config/password-reset.js';
import type { BetterAuth } from '../auth/config/better-auth.config.js';
import { BETTER_AUTH } from '../auth/constants/auth.tokens.js';
import { MailService } from '../mail/mail.service.js';
import { AccountInvitation, type InvitedUser } from './account-invitation.js';

const MS_PER_HOUR = 60 * 60 * 1000;
/** better-auth's own prefix and length for password reset tokens. */
const RESET_TOKEN_PREFIX = 'reset-password:';
const RESET_TOKEN_LENGTH = 24;

/**
 * Sends a single-use link that `POST /auth/reset-password` accepts, like the
 * password recovery (HU-24), but valid for INVITATION_LINK_TTL_HOURS instead of
 * the short recovery TTL, which stays as it is. If the email fails, the user
 * can still ask for a new link with `forgot-password`.
 */
@Injectable()
export class PasswordLinkInvitation extends AccountInvitation {
  private readonly logger = new Logger(PasswordLinkInvitation.name);

  constructor(
    @Inject(BETTER_AUTH) private readonly auth: BetterAuth,
    private readonly config: ConfigService,
    private readonly mail: MailService,
  ) {
    super();
  }

  async send(user: InvitedUser): Promise<void> {
    try {
      const url = await this.createLink(user.id);
      await this.mail.sendAccountInvitationEmail(user.email, user.name, url);
    } catch (error) {
      // The email is never logged.
      this.logger.error(`Account invitation failed: ${describeError(error)}`);
    }
  }

  /** Stores the token where better-auth's reset-password route looks for it. */
  private async createLink(userId: string): Promise<string> {
    const { internalAdapter, baseURL } = await this.auth.$context;
    const token = generateId(RESET_TOKEN_LENGTH);
    const stored = await internalAdapter.createVerificationValue({
      value: userId,
      identifier: `${RESET_TOKEN_PREFIX}${token}`,
      expiresAt: new Date(Date.now() + INVITATION_LINK_TTL_HOURS * MS_PER_HOUR),
    });
    if (!stored) throw new Error('A verification hook vetoed the link.');

    // The link uses the configured frontend, never the Origin header.
    const frontendUrl = stripTrailingSlashes(
      this.config.get<string>('FRONTEND_URL', 'http://localhost:5173'),
    );
    const callbackURL = encodeURIComponent(`${frontendUrl}/reset-password`);
    return `${baseURL}/reset-password/${token}?callbackURL=${callbackURL}`;
  }
}
