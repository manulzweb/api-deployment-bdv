import { Module } from '@nestjs/common';
import { IesController } from './ies.controller.js';
import {
  DefaultGradingModelAvailability,
  GRADING_MODEL_AVAILABILITY,
  IES_AUDIT_LOGGER,
  IES_REPOSITORY,
  IES_TRANSACTION_RUNNER,
  InMemoryIesRepository,
  NoopIesAuditLogger,
  NoopTransactionRunner,
} from './ies.ports.js';
import { IesService } from './ies.service.js';

@Module({
  controllers: [IesController],
  providers: [
    {
      provide: IES_REPOSITORY,
      useClass: InMemoryIesRepository,
    },
    {
      provide: IES_TRANSACTION_RUNNER,
      useClass: NoopTransactionRunner,
    },
    {
      provide: IES_AUDIT_LOGGER,
      useClass: NoopIesAuditLogger,
    },
    {
      provide: GRADING_MODEL_AVAILABILITY,
      useClass: DefaultGradingModelAvailability,
    },
    IesService,
  ],
  exports: [IesService, IES_REPOSITORY],
})
export class IesModule {}
