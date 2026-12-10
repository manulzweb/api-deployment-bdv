import { Module } from '@nestjs/common';
import { AuthBridgeService } from './auth.bridge.service.js';

/**
 * Módulo local que conecta los callbacks de Better Auth con
 * `MailerService` y `AuditService` (ambos globales). El registro de los
 * endpoints `/api/auth/*` ocurre en `AppModule` con
 * `AuthModule.forRoot({ auth })` de `@thallesp/nestjs-better-auth`.
 */
@Module({
  providers: [AuthBridgeService],
})
export class LocalAuthModule {}
