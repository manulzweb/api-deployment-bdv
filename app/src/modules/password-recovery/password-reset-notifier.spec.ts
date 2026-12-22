import { Logger } from '@nestjs/common';
import { PasswordResetHooks } from '../auth/config/password-reset-hooks.js';
import { PasswordResetNotifier } from './password-reset-notifier.js';

const user = {
  id: 'user-1',
  email: 'secret.user@example.com',
  name: 'Ana',
  role: 'ADMIN',
};
const url = 'http://localhost:3000/api/v1/auth/reset-password/tok-secret-123';

function setup(sendPasswordRecoveryEmail: () => Promise<void>) {
  const hooks = new PasswordResetHooks();
  const mail = { sendPasswordRecoveryEmail: vi.fn(sendPasswordRecoveryEmail) };
  const notifier = new PasswordResetNotifier(
    hooks,
    mail as never,
    { record: vi.fn() } as never,
  );
  notifier.onModuleInit();
  return { hooks, mail, notifier };
}

describe('PasswordResetNotifier', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('resolves without waiting for the email to be sent', async () => {
    let finish!: () => void;
    const { hooks, mail, notifier } = setup(
      () => new Promise<void>((resolve) => (finish = resolve)),
    );

    await hooks.sendResetPassword({ user, url });

    expect(mail.sendPasswordRecoveryEmail).toHaveBeenCalledWith(
      user.email,
      user.name,
      url,
    );
    let flushed = false;
    const flushing = notifier.flush().then(() => (flushed = true));
    await Promise.resolve();
    expect(flushed).toBe(false);
    finish();
    await flushing;
    expect(flushed).toBe(true);
  });

  it('logs a delivery failure without propagating it or leaking data', async () => {
    const errorLog = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const { hooks, notifier } = setup(() =>
      Promise.reject(
        Object.assign(
          new Error(`Invalid login for ${user.email} while sending ${url}`),
          { name: 'MailerSmtpError', code: 'EAUTH', responseCode: 454 },
        ),
      ),
    );

    await expect(
      hooks.sendResetPassword({ user, url }),
    ).resolves.toBeUndefined();
    await notifier.flush();

    expect(errorLog).toHaveBeenCalledTimes(1);
    const logged = String(errorLog.mock.calls[0]?.[0]);
    expect(logged).toContain('Failed to send the password recovery email');
    expect(logged).toContain('EAUTH');
    expect(logged).not.toContain(user.email);
    expect(logged).not.toContain('tok-secret-123');
    expect(logged).not.toContain('http');
  });
});
