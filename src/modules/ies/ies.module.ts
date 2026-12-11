import { Module } from '@nestjs/common';
import { CommonModule } from '../../common/common.module.js';
import {
  GradingModelAvailability,
  PendingGradingModelAvailability,
} from './grading-model-availability.js';
import { IesController } from './ies.controller.js';
import { IesService } from './ies.service.js';
import { IesRepository } from './repositories/ies.repository.js';
import { InMemoryIesRepository } from './repositories/in-memory-ies.repository.js';

@Module({
  imports: [CommonModule],
  controllers: [IesController],
  providers: [
    IesService,
    { provide: IesRepository, useClass: InMemoryIesRepository },
    {
      provide: GradingModelAvailability,
      useClass: PendingGradingModelAvailability,
    },
  ],
  exports: [IesService],
})
export class IesModule {}
