import { Global, Module } from '@nestjs/common';
import { CommonModule } from '../../common/common.module.js';
import { AcademicPeriodsModule } from '../academic-periods/academic-periods.module.js';
import { IesModule } from '../ies/ies.module.js';
import { GradingModelAssignmentDao } from './dao/grading-model-assignment.dao.js';
import { GradingModelDao } from './dao/grading-model.dao.js';
import { InMemoryGradingModelAssignmentDao } from './dao/in-memory-grading-model-assignment.dao.js';
import { InMemoryGradingModelDao } from './dao/in-memory-grading-model.dao.js';
import { AssignedGradingModelAvailability } from './grading-model-availability.adapter.js';
import { GradingModelAssignmentsController } from './grading-model-assignments.controller.js';
import { GradingModelsController } from './grading-models.controller.js';
import { GradingModelAssignmentsService } from './services/grading-model-assignments.service.js';
import { GradingModelPublicationService } from './services/grading-model-publication.service.js';
import { GradingModelsService } from './services/grading-models.service.js';

/**
 * Global only so that IesModule can find AssignedGradingModelAvailability
 * without importing this module, which imports IesModule (no cycle).
 */
@Global()
@Module({
  imports: [CommonModule, IesModule, AcademicPeriodsModule],
  controllers: [GradingModelsController, GradingModelAssignmentsController],
  providers: [
    GradingModelsService,
    GradingModelPublicationService,
    GradingModelAssignmentsService,
    AssignedGradingModelAvailability,
    { provide: GradingModelDao, useClass: InMemoryGradingModelDao },
    {
      provide: GradingModelAssignmentDao,
      useClass: InMemoryGradingModelAssignmentDao,
    },
  ],
  exports: [GradingModelsService, AssignedGradingModelAvailability],
})
export class GradingModelsModule {}
