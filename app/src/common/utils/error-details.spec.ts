import { describeError } from './error-details.js';

describe('describeError', () => {
  it('keeps technical SMTP fields', () => {
    const error = Object.assign(new Error('Mail command failed'), {
      code: 'EAUTH',
      command: 'AUTH PLAIN',
      responseCode: 535,
    });

    const description = describeError(error);

    expect(description).toContain('Error');
    expect(description).toContain('code=EAUTH');
    expect(description).toContain('command=AUTH PLAIN');
    expect(description).toContain('responseCode=535');
  });

  it('redacts e-mails, URLs and reset tokens', () => {
    const error = new Error(
      'Could not send to user@example.com from https://api.test/reset-password/abc?token=xyz reset-password:abc123',
    );

    const description = describeError(error);

    expect(description).not.toContain('user@example.com');
    expect(description).not.toContain('https://api.test');
    expect(description).not.toContain('reset-password:abc123');
    expect(description).toContain('[email]');
    expect(description).toContain('[url]');
    expect(description).toContain('[reset-token]');
  });

  it('redacts every e-mail and keeps the surrounding text', () => {
    expect(
      describeError(
        '550 <first.last+tag@example.com>, root@localhost rejected',
      ),
    ).toBe('550 <[email]>, [email] rejected');
  });

  it('sanitizes very long messages in linear time', () => {
    const message = 'a'.repeat(200_000);
    const startedAt = performance.now();

    expect(describeError(message)).toBe(message);
    expect(performance.now() - startedAt).toBeLessThan(1_000);
  });

  it('handles non-error values without throwing', () => {
    expect(describeError('plain failure')).toBe('plain failure');
    expect(describeError(undefined)).toBe('unknown error');
  });
});
