import { Module } from '@nestjs/common';
import { CommonModule } from '../../common/common.module.js';
import { AssignedGradingModelAvailability } from '../grading-models/grading-model-availability.adapter.js';
import {
  GradingModelAvailability,
  PendingGradingModelAvailability,
} from './grading-model-availability.js';
import { IesController } from './ies.controller.js';
import { IesService } from './ies.service.js';
import { IesDao } from './dao/ies.dao.js';
import { InMemoryIesDao } from './dao/in-memory-ies.dao.js';

@Module({
  imports: [CommonModule],
  controllers: [IesController],
  providers: [
    IesService,
    { provide: IesDao, useClass: InMemoryIesDao },
    // GradingModelsModule (global) provides the real answer; without it,
    // for instance in tests that load only this module, no IES has a model.
    {
      provide: GradingModelAvailability,
      inject: [{ token: AssignedGradingModelAvailability, optional: true }],
      useFactory: (assigned?: AssignedGradingModelAvailability) =>
        assigned ?? new PendingGradingModelAvailability(),
    },
  ],
  exports: [IesService],
})
export class IesModule {}
