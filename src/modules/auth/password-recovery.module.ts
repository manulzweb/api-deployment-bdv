import { Module } from '@nestjs/common';
import { PasswordRecoveryController } from './password-recovery.controller.js';
import { PasswordRecoveryService } from './password-recovery.service.js';

/**
 * HU-24 — Password recovery.
 *
 * Independent from the HU-23 authentication module: it is imported in
 * AppModule and reuses the global Better Auth instance (BETTER_AUTH), without
 * duplicating configuration or touching the teammate's files.
 */
@Module({
  controllers: [PasswordRecoveryController],
  providers: [PasswordRecoveryService],
})
export class PasswordRecoveryModule {}
