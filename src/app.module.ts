// src/app.module.ts

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AcademicPeriodsModule } from './modules/academic-periods/academic-periods.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AuditInterceptor } from './modules/audit/interceptors/audit.interceptor.js';
import { AuthModule } from './modules/auth/index.js';
import { BeneficiariesModule } from './modules/beneficiaries/beneficiaries.module.js';
import configuration from './config/configuration.js';
import { IesModule } from './modules/ies/ies.module.js';
import { MailModule } from './modules/mail/mail.module.js';
import { PasswordRecoveryModule } from './modules/password-recovery/password-recovery.module.js';
import { PrismaModule } from './database/prisma.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
    }),
    // 20 requests per minute and client unless a route sets its own limit.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 20 }]),
    PrismaModule,
    MailModule,
    AuditModule,
    // forRoot() lee BETTER_AUTH_* y DATABASE_URL: ConfigModule debe ir antes.
    AuthModule.forRoot(),
    PasswordRecoveryModule,
    BeneficiariesModule,
    IesModule,
    AcademicPeriodsModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
  ],
})
export class AppModule {}
