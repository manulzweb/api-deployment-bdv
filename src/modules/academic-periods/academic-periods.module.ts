import { Module } from '@nestjs/common';
import { CommonModule } from '../../common/common.module.js';
import { IesModule } from '../ies/ies.module.js';
import { AcademicPeriodsController } from './academic-periods.controller.js';
import { AcademicPeriodDao } from './dao/academic-period.dao.js';
import { PrismaAcademicPeriodDao } from './dao/prisma-academic-period.dao.js';
import { PrismaPeriodIesConfigDao } from './dao/prisma-period-ies-config.dao.js';
import { PeriodIesConfigDao } from './dao/period-ies-config.dao.js';
import { AcademicPeriodsService } from './services/academic-periods.service.js';
import { PeriodIesQueryService } from './services/period-ies-query.service.js';
import { PeriodIesService } from './services/period-ies.service.js';
import { PeriodLifecycleService } from './services/period-lifecycle.service.js';

@Module({
  imports: [CommonModule, IesModule],
  controllers: [AcademicPeriodsController],
  providers: [
    AcademicPeriodsService,
    PeriodLifecycleService,
    PeriodIesService,
    PeriodIesQueryService,
    {
      provide: AcademicPeriodDao,
      useClass: PrismaAcademicPeriodDao,
    },
    {
      provide: PeriodIesConfigDao,
      useClass: PrismaPeriodIesConfigDao,
    },
  ],
  exports: [AcademicPeriodsService, PeriodIesService],
})
export class AcademicPeriodsModule {}
