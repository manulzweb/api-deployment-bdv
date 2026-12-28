import { Module } from '@nestjs/common';
import { AcademicPeriodDao } from '../academic-periods/dao/academic-period.dao.js';
import { PrismaAcademicPeriodDao } from '../academic-periods/dao/prisma-academic-period.dao.js';
import { AcademicPeriodsService } from '../academic-periods/services/academic-periods.service.js';
import { MailModule } from '../mail/mail.module.js';
import { AlertDetectionService } from './alert-detection.service.js';
import { AlertNoticeService } from './alert-notice.service.js';
import { AlertSweep } from './alert-sweep.service.js';
import { AlertSweepDao } from './dao/alert-sweep.dao.js';
import { NoticeDao } from './dao/notice.dao.js';
import { PrismaAlertSweepDao } from './dao/prisma-alert-sweep.dao.js';
import { PrismaNoticeDao } from './dao/prisma-notice.dao.js';

/** Detects missing records and sends the reminders. Only the worker process loads it. */
@Module({
  imports: [MailModule],
  providers: [
    AlertSweep,
    AlertDetectionService,
    AlertNoticeService,
    AcademicPeriodsService,
    { provide: AcademicPeriodDao, useClass: PrismaAcademicPeriodDao },
    { provide: AlertSweepDao, useClass: PrismaAlertSweepDao },
    { provide: NoticeDao, useClass: PrismaNoticeDao },
  ],
  exports: [AlertSweep],
})
export class AlertSweepModule {}
