import { requiresTls } from './smtp-tls.js';

describe('requiresTls', () => {
  const plain = { host: 'mailpit', secure: false, nodeEnv: 'development' };

  it('lets the local mail catcher receive without TLS in development', () => {
    expect(requiresTls(plain)).toBe(false);
  });

  it('requires TLS for any other server', () => {
    expect(requiresTls({ ...plain, host: 'smtp.example.com' })).toBe(true);
  });

  it('requires TLS in production, whatever the host', () => {
    expect(requiresTls({ ...plain, nodeEnv: 'production' })).toBe(true);
  });

  it('does not upgrade a connection that already uses TLS', () => {
    expect(requiresTls({ ...plain, secure: true })).toBe(false);
  });
});
