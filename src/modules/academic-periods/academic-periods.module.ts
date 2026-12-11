import { Module } from '@nestjs/common';
import { CommonModule } from '../../common/common.module.js';
import { IesModule } from '../ies/ies.module.js';
import { AcademicPeriodsController } from './academic-periods.controller.js';
import { AcademicPeriodsRepository } from './repositories/academic-periods.repository.js';
import { InMemoryAcademicPeriodsRepository } from './repositories/in-memory-academic-periods.repository.js';
import { InMemoryPeriodIesConfigRepository } from './repositories/in-memory-period-ies-config.repository.js';
import { PeriodIesConfigRepository } from './repositories/period-ies-config.repository.js';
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
      provide: AcademicPeriodsRepository,
      useClass: InMemoryAcademicPeriodsRepository,
    },
    {
      provide: PeriodIesConfigRepository,
      useClass: InMemoryPeriodIesConfigRepository,
    },
  ],
  exports: [AcademicPeriodsService, PeriodIesService],
})
export class AcademicPeriodsModule {}
