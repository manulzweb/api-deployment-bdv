import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MailerModule } from '@nestjs-modules/mailer';
import { MailService } from './mail.service.js';
import { requiresTls } from './rules/smtp-tls.js';

/**
 * Reads the first non-empty environment variable from `keys`.
 * `SMTP_*` is the canonical name; `MAIL_*` is kept as a backward-compatible
 * fallback for deployments that already use it.
 */
function readEnv(
  configService: ConfigService,
  keys: readonly string[],
): string | undefined {
  for (const key of keys) {
    const value = configService.get<string>(key);
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim();
    }
  }
  return undefined;
}

@Global()
@Module({
  imports: [
    MailerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const host = readEnv(configService, ['SMTP_HOST', 'MAIL_HOST']);
        const port = Number(
          readEnv(configService, ['SMTP_PORT', 'MAIL_PORT']) ?? 587,
        );
        const user = readEnv(configService, ['SMTP_USER', 'MAIL_USER']);
        const pass = readEnv(configService, [
          'SMTP_PASS',
          'MAIL_PASSWORD',
          'MAIL_PASS',
        ]);
        const from = readEnv(configService, ['SMTP_FROM', 'MAIL_FROM']) ?? user;

        if (!host && configService.get<string>('NODE_ENV') !== 'production') {
          // CI and test containers have no SMTP server: build the message
          // without sending it so the app can still start.
          return { transport: { jsonTransport: true } };
        }
        if (!host) {
          throw new Error(
            'SMTP_HOST (or MAIL_HOST) is required to configure the mail transport.',
          );
        }
        if (!Number.isInteger(port) || port <= 0) {
          throw new Error('SMTP_PORT (or MAIL_PORT) must be a valid port.');
        }
        if (user && !pass) {
          throw new Error(
            'SMTP_PASS (or MAIL_PASSWORD) is required when SMTP_USER is set.',
          );
        }

        // Port 465 uses implicit TLS (secure: true). Port 587 starts in
        // plaintext and upgrades through STARTTLS (secure: false + requireTLS).
        const secure = port === 465;

        return {
          transport: {
            // Reuse the authenticated SMTP session: a new login per email
            // makes Gmail answer 454 "Too many login attempts".
            pool: true,
            maxConnections: 2,
            maxMessages: 100,
            host,
            port,
            secure,
            requireTLS: requiresTls({
              host,
              secure,
              nodeEnv: configService.get<string>('NODE_ENV'),
            }),
            auth: user ? { user, pass } : undefined,
            connectionTimeout: 10_000,
            greetingTimeout: 10_000,
            socketTimeout: 15_000,
            tls: { minVersion: 'TLSv1.2' },
          },
          defaults: {
            from: from ? `"Beca de tu Vida Support" <${from}>` : undefined,
          },
        };
      },
    }),
  ],
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
