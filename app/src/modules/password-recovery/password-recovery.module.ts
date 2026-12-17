import { Module } from '@nestjs/common';
import { PasswordRecoveryController } from './password-recovery.controller.js';
import { PasswordRecoveryService } from './password-recovery.service.js';
import { PasswordResetNotifier } from './password-reset-notifier.js';

/** HU-24: password recovery through the Better Auth instance of HU-23. */
@Module({
  controllers: [PasswordRecoveryController],
  providers: [PasswordRecoveryService, PasswordResetNotifier],
})
export class PasswordRecoveryModule {}
