// src/app.module.ts

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { throttleConfig } from './config/throttle.js';
import { AcademicPeriodsModule } from './modules/academic-periods/academic-periods.module.js';
import { AcademicTrackingModule } from './modules/academic-tracking/academic-tracking.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AuditInterceptor } from './common/interceptors/audit.interceptor.js';
import { AuthModule } from './modules/auth/index.js';
import { BeneficiariesModule } from './modules/beneficiaries/beneficiaries.module.js';
import configuration from './config/configuration.js';
import { GradingModelsModule } from './modules/grading-models/grading-models.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { IesModule } from './modules/ies/ies.module.js';
import { MailModule } from './modules/mail/mail.module.js';
import { PasswordRecoveryModule } from './modules/password-recovery/password-recovery.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { ProgramsModule } from './modules/programs/programs.module.js';
import { PrismaModule } from './database/prisma.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
    }),
    ThrottlerModule.forRoot(throttleConfig),
    PrismaModule,
    HealthModule,
    MailModule,
    AuditModule,
    // forRoot() lee BETTER_AUTH_* y DATABASE_URL: ConfigModule debe ir antes.
    AuthModule.forRoot(),
    PasswordRecoveryModule,
    BeneficiariesModule,
    IesModule,
    AcademicPeriodsModule,
    UsersModule,
    ProgramsModule,
    NotificationsModule,
    GradingModelsModule,
    AcademicTrackingModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
  ],
})
export class AppModule {}
