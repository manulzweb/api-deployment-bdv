import { Module } from '@nestjs/common';
import { CommonModule } from '../../common/common.module.js';
import { IesModule } from '../ies/ies.module.js';
import { AcademicPeriodsController } from './academic-periods.controller.js';
import { AcademicPeriodDao } from './dao/academic-period.dao.js';
import { InMemoryAcademicPeriodDao } from './dao/in-memory-academic-period.dao.js';
import { InMemoryPeriodIesConfigDao } from './dao/in-memory-period-ies-config.dao.js';
import { PeriodIesConfigDao } from './dao/period-ies-config.dao.js';
import { AcademicPeriodsService } from './services/academic-periods.service.js';
import { PeriodIesService } from './services/period-ies.service.js';
import { PeriodLifecycleService } from './services/period-lifecycle.service.js';

@Module({
  imports: [CommonModule, IesModule],
  controllers: [AcademicPeriodsController],
  providers: [
    AcademicPeriodsService,
    PeriodLifecycleService,
    PeriodIesService,
    {
      provide: AcademicPeriodDao,
      useClass: InMemoryAcademicPeriodDao,
    },
    {
      provide: PeriodIesConfigDao,
      useClass: InMemoryPeriodIesConfigDao,
    },
  ],
  exports: [AcademicPeriodsService, PeriodIesService],
})
export class AcademicPeriodsModule {}
