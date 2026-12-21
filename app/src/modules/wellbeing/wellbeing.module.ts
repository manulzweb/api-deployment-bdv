import { Module } from '@nestjs/common';
import { CommonModule } from '../../common/common.module.js';
import { AcademicTrackingModule } from '../academic-tracking/academic-tracking.module.js';
import { PrismaWellbeingIndicatorDao } from './dao/prisma-wellbeing-indicator.dao.js';
import { WellbeingIndicatorDao } from './dao/wellbeing-indicator.dao.js';
import { WellbeingController } from './wellbeing.controller.js';
import { WellbeingService } from './wellbeing.service.js';

/** Wellbeing and life-project indicators of the tracking records (HU-12). */
@Module({
  imports: [CommonModule, AcademicTrackingModule],
  controllers: [WellbeingController],
  providers: [
    WellbeingService,
    { provide: WellbeingIndicatorDao, useClass: PrismaWellbeingIndicatorDao },
  ],
})
export class WellbeingModule {}
