// src/app.module.ts

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { PrismaModule } from './prisma/prisma.module.js';
import { MailModule } from './mail/mail.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AuditInterceptor } from './modules/audit/interceptors/audit.interceptor.js';
import { AuthModule } from '@thallesp/nestjs-better-auth';
import { auth } from './auth/auth.config.js';
import { LocalAuthModule } from './auth/auth.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 20 }]),
    PrismaModule,
    MailModule,
    AuditModule,
    // Endpoints oficiales de Better Auth bajo /api/auth/* y guard global.
    // Las rutas públicas nuevas deben marcarse con @AllowAnonymous().
    AuthModule.forRoot({ auth }),
    LocalAuthModule,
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
