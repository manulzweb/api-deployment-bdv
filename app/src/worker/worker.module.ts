import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from '../config/env.schema.js';
import { JobQueueModule } from '../database/queue/job-queue.module.js';
import { PrismaModule } from '../database/prisma.module.js';
import { TrackingSweepModule } from '../modules/academic-tracking/tracking-sweep.module.js';
import { MailModule } from '../modules/mail/mail.module.js';
import { AlertSweepModule } from '../modules/notifications/alert-sweep.module.js';
import { ReportWorkerModule } from '../modules/reports/report-worker.module.js';
import { RiskWorkerModule } from '../modules/risk/risk-worker.module.js';
import { BackgroundWorker } from './processors/background-worker.service.js';

/**
 * The background jobs, in their own process: it takes them from Redis and
 * serves no route, so the API only answers requests.
 */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
      envFilePath: ['.env', '../.env'],
    }),
    PrismaModule,
    JobQueueModule,
    MailModule,
    RiskWorkerModule,
    ReportWorkerModule,
    AlertSweepModule,
    TrackingSweepModule,
  ],
  providers: [BackgroundWorker],
})
export class WorkerModule {}
