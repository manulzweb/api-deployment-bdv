import { Module } from '@nestjs/common';
import { IesModule } from '../ies/ies.module.js';
import { AccountInvitation } from './account-invitation.js';
import { BetterAuthUsersDao } from './dao/better-auth-users.dao.js';
import { UsersDao } from './dao/users.dao.js';
import { PasswordLinkInvitation } from './password-link-invitation.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

/** HU-21: user and role administration (RBAC). */
@Module({
  imports: [IesModule],
  controllers: [UsersController],
  providers: [
    UsersService,
    { provide: UsersDao, useClass: BetterAuthUsersDao },
    { provide: AccountInvitation, useClass: PasswordLinkInvitation },
  ],
  exports: [AccountInvitation],
})
export class UsersModule {}
