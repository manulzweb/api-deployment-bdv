import { Module } from '@nestjs/common';
import { BetterAuthUserSessionsDao } from './dao/better-auth-user-sessions.dao.js';
import { UserSessionsDao } from './dao/user-sessions.dao.js';
import { SessionsController } from './sessions.controller.js';
import { SessionsService } from './sessions.service.js';

/** Lets each user see and close their own open sessions. */
@Module({
  controllers: [SessionsController],
  providers: [
    SessionsService,
    { provide: UserSessionsDao, useClass: BetterAuthUserSessionsDao },
  ],
})
export class SessionsModule {}
