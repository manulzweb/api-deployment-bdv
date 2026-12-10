import { Module } from '@nestjs/common';
import { AcademicPeriodsController } from './academic-periods.controller.js';
import {
  DefaultIesExistenceChecker,
  InMemoryPeriodosIesConfigRepository,
  InMemoryPeriodosRepository,
  NoopPeriodAuditLogger,
  NoopPeriodEventEmitter,
  NoopPeriodTransactionRunner,
  PERIODOS_AUDIT_LOGGER,
  PERIODOS_EVENT_EMITTER,
  PERIODOS_IES_CONFIG_REPOSITORY,
  PERIODOS_IES_EXISTENCE_CHECKER,
  PERIODOS_REPOSITORY,
  PERIODOS_TRANSACTION_RUNNER,
} from './academic-periods.ports.js';
import { AcademicPeriodsService } from './academic-periods.service.js';

@Module({
  controllers: [AcademicPeriodsController],
  providers: [
    {
      provide: PERIODOS_REPOSITORY,
      useClass: InMemoryPeriodosRepository,
    },
    {
      provide: PERIODOS_IES_CONFIG_REPOSITORY,
      useClass: InMemoryPeriodosIesConfigRepository,
    },
    {
      provide: PERIODOS_TRANSACTION_RUNNER,
      useClass: NoopPeriodTransactionRunner,
    },
    {
      provide: PERIODOS_AUDIT_LOGGER,
      useClass: NoopPeriodAuditLogger,
    },
    {
      provide: PERIODOS_EVENT_EMITTER,
      useClass: NoopPeriodEventEmitter,
    },
    {
      provide: PERIODOS_IES_EXISTENCE_CHECKER,
      useClass: DefaultIesExistenceChecker,
    },
    AcademicPeriodsService,
  ],
  exports: [
    AcademicPeriodsService,
    PERIODOS_REPOSITORY,
    PERIODOS_IES_CONFIG_REPOSITORY,
  ],
})
export class AcademicPeriodsModule {}
