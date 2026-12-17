import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  INVITATION_LINK_TTL_HOURS,
  RESET_LINK_TTL_MINUTES,
} from '../../config/password-reset.js';
import type { BetterAuth } from '../auth/config/better-auth.config.js';
import type { MailService } from '../mail/mail.service.js';
import { PasswordLinkInvitation } from './password-link-invitation.js';

const NOW = new Date('2027-01-10T12:00:00Z');
const HOUR_MS = 60 * 60 * 1000;
const user = { id: 'user-1', email: 'new@example.com', name: 'New User' };

describe('PasswordLinkInvitation', () => {
  const createVerificationValue = vi.fn();
  const sendAccountInvitationEmail = vi.fn();
  let invitation: PasswordLinkInvitation;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    createVerificationValue
      .mockReset()
      .mockImplementation(async (data: object) => ({ id: 'v-1', ...data }));
    sendAccountInvitationEmail.mockReset().mockResolvedValue(undefined);
    const auth = {
      $context: Promise.resolve({
        baseURL: 'http://api.test/api/auth',
        internalAdapter: { createVerificationValue },
      }),
    } as unknown as BetterAuth;
    const config = {
      get: () => 'http://front.test/',
    } as unknown as ConfigService;
    const mail = { sendAccountInvitationEmail } as unknown as MailService;
    invitation = new PasswordLinkInvitation(auth, config, mail);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('emails a reset-password link that lasts the invitation TTL', async () => {
    await invitation.send(user);

    const [stored] = createVerificationValue.mock.calls[0] as [
      { value: string; identifier: string; expiresAt: Date },
    ];
    const token = stored.identifier.replace('reset-password:', '');
    expect(stored.value).toBe('user-1');
    expect(token).toMatch(/^[A-Za-z0-9]{24}$/);
    expect(stored.expiresAt.getTime() - NOW.getTime()).toBe(
      INVITATION_LINK_TTL_HOURS * HOUR_MS,
    );
    expect(INVITATION_LINK_TTL_HOURS).toBeGreaterThanOrEqual(24);
    expect(INVITATION_LINK_TTL_HOURS).toBeLessThanOrEqual(72);
    expect(RESET_LINK_TTL_MINUTES).toBe(15);
    expect(sendAccountInvitationEmail).toHaveBeenCalledWith(
      'new@example.com',
      'New User',
      `http://api.test/api/auth/reset-password/${token}?callbackURL=${encodeURIComponent('http://front.test/reset-password')}`,
    );
  });

  it('does not throw when the email fails, and does not log the address', async () => {
    const logged = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    sendAccountInvitationEmail.mockRejectedValueOnce(new Error('SMTP down'));

    await expect(invitation.send(user)).resolves.toBeUndefined();

    expect(sendAccountInvitationEmail).toHaveBeenCalledTimes(1);
    expect(logged).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(logged.mock.calls)).toContain('SMTP down');
    expect(JSON.stringify(logged.mock.calls)).not.toContain(user.email);
  });

  it('sends nothing when the token cannot be stored', async () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    createVerificationValue.mockResolvedValueOnce(null);

    await expect(invitation.send(user)).resolves.toBeUndefined();
    expect(sendAccountInvitationEmail).not.toHaveBeenCalled();
  });
});
