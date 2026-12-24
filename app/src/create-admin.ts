import { parseArgs } from 'node:util';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { validateEnv } from './config/env.schema.js';
import { PrismaModule } from './database/prisma.module.js';
import { AuthModule } from './modules/auth/index.js';
import { MailModule } from './modules/mail/mail.module.js';
import { AccountInvitation } from './modules/users/account-invitation.js';
import { BetterAuthUsersDao } from './modules/users/dao/better-auth-users.dao.js';
import { UsersDao } from './modules/users/dao/users.dao.js';
import { FirstAdminService } from './modules/users/first-admin.service.js';
import { PasswordLinkInvitation } from './modules/users/password-link-invitation.js';
import { createUserSchema } from './modules/users/schemas/create-user.schema.js';

/** First administrator of a new installation. No HTTP server or workers. */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
      envFilePath: ['.env', '../.env'],
    }),
    PrismaModule,
    MailModule,
    AuthModule.forRoot(),
  ],
  providers: [
    FirstAdminService,
    { provide: UsersDao, useClass: BetterAuthUsersDao },
    { provide: AccountInvitation, useClass: PasswordLinkInvitation },
  ],
})
class CreateAdminModule {}

const USAGE =
  'Usage: node dist/create-admin.js --email <email> --name "<full name>"';

async function createAdmin(): Promise<string> {
  const { values } = parseArgs({
    options: { email: { type: 'string' }, name: { type: 'string' } },
  });
  const input = createUserSchema
    .pick({ email: true, name: true })
    .safeParse(values);
  if (!input.success) throw new Error(USAGE);

  const app = await NestFactory.createApplicationContext(CreateAdminModule, {
    logger: ['error'], // the reason of a failed email
    abortOnError: false,
  });
  try {
    const { created, invited } = await app
      .get(FirstAdminService)
      .create(input.data);
    if (!invited) {
      throw new Error(
        'The account is ready, but its email could not be sent. Check SMTP_* and run the command again.',
      );
    }
    return created
      ? 'Administrator created. The link to choose the password is in the email.'
      : 'The account already existed. A new link was sent by email.';
  } finally {
    await app.close();
  }
}

try {
  process.stdout.write(`${await createAdmin()}\n`);
  // The SMTP and better-auth pools would keep the process open.
  process.exit(0);
} catch (error) {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exit(1);
}
