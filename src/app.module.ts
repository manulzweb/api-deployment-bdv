import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { PrismaModule } from './prisma/prisma.module.js';
import { MailModule } from './mail/mail.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AuditInterceptor } from './modules/audit/interceptors/audit.interceptor.js';
import { AuthModule } from './auth/index.js';
import configuration from './common/configuration/configuration.js';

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
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: AuditInterceptor,
    },
  ],
})
export class AppModule {}
