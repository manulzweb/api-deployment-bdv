// src/app.module.ts

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { RateLimitModule } from './config/throttle.js';
import { AlertActionsModule } from './modules/alert-actions/alert-actions.module.js';
import { AcademicPeriodsModule } from './modules/academic-periods/academic-periods.module.js';
import { AcademicTrackingModule } from './modules/academic-tracking/academic-tracking.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AuditInterceptor } from './common/interceptors/audit.interceptor.js';
import { ConsolidatedReadInterceptor } from './common/interceptors/consolidated-read.interceptor.js';
import { AuthModule } from './modules/auth/index.js';
import { BeneficiariesModule } from './modules/beneficiaries/beneficiaries.module.js';
import { CondonationPlansModule } from './modules/condonation-plans/condonation-plans.module.js';
import configuration from './config/configuration.js';
import { validateEnv } from './config/env.schema.js';
import { GradingModelsModule } from './modules/grading-models/grading-models.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { IesModule } from './modules/ies/ies.module.js';
import { MailModule } from './modules/mail/mail.module.js';
import { PasswordRecoveryModule } from './modules/password-recovery/password-recovery.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { ProgramsModule } from './modules/programs/programs.module.js';
import { ReportsModule } from './modules/reports/reports.module.js';
import { PromotionsModule } from './modules/promotions/promotions.module.js';
import { SessionsModule } from './modules/sessions/sessions.module.js';
import { SelfReportsModule } from './modules/self-reports/self-reports.module.js';
import { EvidencesModule } from './modules/evidences/evidences.module.js';
import { WellbeingModule } from './modules/wellbeing/wellbeing.module.js';
import { PrismaModule } from './database/prisma.module.js';
import { JobQueueModule } from './database/queue/job-queue.module.js';
import { RedisModule } from './database/redis/redis.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';
import { RiskOverviewModule } from './modules/risk/risk-overview.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      validate: validateEnv,
      // docker compose reads .env at the repository root; an app/.env, if any, wins.
      envFilePath: ['.env', '../.env'],
    }),
    PrismaModule,
    RedisModule,
    JobQueueModule,
    HealthModule,
    MailModule,
    AuditModule,
    // forRoot() lee BETTER_AUTH_* y DATABASE_URL: ConfigModule debe ir antes.
    AuthModule.forRoot(),
    RateLimitModule,
    PasswordRecoveryModule,
    SessionsModule,
    BeneficiariesModule,
    CondonationPlansModule,
    IesModule,
    AcademicPeriodsModule,
    UsersModule,
    ProgramsModule,
    NotificationsModule,
    GradingModelsModule,
    AcademicTrackingModule,
    PromotionsModule,
    SelfReportsModule,
    WellbeingModule,
    EvidencesModule,
    DashboardModule,
    RiskOverviewModule,
    AlertActionsModule,
    ReportsModule,
  ],
  providers: [
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
    { provide: APP_INTERCEPTOR, useClass: ConsolidatedReadInterceptor },
  ],
})
export class AppModule {}
