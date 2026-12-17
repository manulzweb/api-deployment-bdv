import { Module } from '@nestjs/common';
import { CommonModule } from '../../common/common.module.js';
import { AcademicPeriodsModule } from '../academic-periods/academic-periods.module.js';
import { MailModule } from '../mail/mail.module.js';
import { DeadlineRecipientDao } from './dao/deadline-recipient.dao.js';
import { PrismaDeadlineRecipientDao } from './dao/prisma-deadline-recipient.dao.js';
import { PeriodDeadlineNotifier } from './period-deadline-notifier.js';

@Module({
  imports: [CommonModule, AcademicPeriodsModule, MailModule],
  providers: [
    PeriodDeadlineNotifier,
    { provide: DeadlineRecipientDao, useClass: PrismaDeadlineRecipientDao },
  ],
})
export class NotificationsModule {}
