import { Module } from '@nestjs/common';
import { AcademicPeriodsModule } from '../academic-periods/academic-periods.module.js';
import { MailModule } from '../mail/mail.module.js';
import { AlertDetectionService } from './alert-detection.service.js';
import { AlertNoticeService } from './alert-notice.service.js';
import { AlertSweep } from './alert-sweep.service.js';
import { AlertSweepDao } from './dao/alert-sweep.dao.js';
import { NoticeDao } from './dao/notice.dao.js';
import { PrismaAlertSweepDao } from './dao/prisma-alert-sweep.dao.js';
import { PrismaNoticeDao } from './dao/prisma-notice.dao.js';

@Module({
  imports: [AcademicPeriodsModule, MailModule],
  providers: [
    AlertSweep,
    AlertDetectionService,
    AlertNoticeService,
    { provide: AlertSweepDao, useClass: PrismaAlertSweepDao },
    { provide: NoticeDao, useClass: PrismaNoticeDao },
  ],
})
export class AlertSweepModule {}
