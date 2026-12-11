// src/app.module.ts

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { PrismaModule } from './prisma/prisma.module.js';
import { MailModule } from './mail/mail.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AuditInterceptor } from './modules/audit/interceptors/audit.interceptor.js';
import { AuthModule } from './auth/index.js';
import { AuthBridgeService } from './auth/auth.bridge.service.js';
import { PasswordRecoveryModule } from './modules/auth/password-recovery.module.js';
import configuration from './common/configuration/configuration.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
    }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 20 }]),
    PrismaModule,
    MailModule,
    AuditModule,
    // HU-23: forRoot() lee BETTER_AUTH_* y DATABASE_URL: ConfigModule debe ir antes.
    // Este módulo monta Better Auth vía montarBetterAuth() en main.ts;
    // no agregar @thallesp/nestjs-better-auth (doble montaje en /api/auth/*).
    AuthModule.forRoot(),
    // HU-24: endpoints /auth/forgot-password y /auth/reset-password (fachada
    // sobre la instancia de Better Auth de la HU-23).
    PasswordRecoveryModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: AuditInterceptor,
    },
    // HU-24: registra en Better Auth los callbacks de correo (MailService) y
    // auditoría (AuditService) para el flujo de recuperación de contraseña.
    AuthBridgeService,
  ],
})
export class AppModule {}
