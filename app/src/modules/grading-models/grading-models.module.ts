import { Global, Module } from '@nestjs/common';
import { CommonModule } from '../../common/common.module.js';
import { GradingModelAvailability } from '../../common/ports/grading-model-availability.js';
import { AcademicPeriodsModule } from '../academic-periods/academic-periods.module.js';
import { IesModule } from '../ies/ies.module.js';
import { ProgramsModule } from '../programs/programs.module.js';
import { GradingModelAssignmentDao } from './dao/grading-model-assignment.dao.js';
import { GradingModelDao } from './dao/grading-model.dao.js';
import { ClosedPeriodDao } from './dao/closed-period.dao.js';
import { PrismaClosedPeriodDao } from './dao/prisma-closed-period.dao.js';
import { PrismaGradingModelAssignmentDao } from './dao/prisma-grading-model-assignment.dao.js';
import { PrismaGradingModelDao } from './dao/prisma-grading-model.dao.js';
import { AssignedGradingModelAvailability } from './grading-model-availability.adapter.js';
import { GradingModelAssignmentsController } from './grading-model-assignments.controller.js';
import { GradingModelsController } from './grading-models.controller.js';
import { GradingModelAssignmentsService } from './services/grading-model-assignments.service.js';
import { GradingModelPublicationService } from './services/grading-model-publication.service.js';
import { GradingModelsService } from './services/grading-models.service.js';

/**
 * Global only so that IesModule receives GradingModelAvailability without
 * importing this module, which imports IesModule.
 */
@Global()
@Module({
  imports: [CommonModule, IesModule, AcademicPeriodsModule, ProgramsModule],
  controllers: [GradingModelsController, GradingModelAssignmentsController],
  providers: [
    GradingModelsService,
    GradingModelPublicationService,
    GradingModelAssignmentsService,
    {
      provide: GradingModelAvailability,
      useClass: AssignedGradingModelAvailability,
    },
    { provide: GradingModelDao, useClass: PrismaGradingModelDao },
    {
      provide: GradingModelAssignmentDao,
      useClass: PrismaGradingModelAssignmentDao,
    },
    { provide: ClosedPeriodDao, useClass: PrismaClosedPeriodDao },
  ],
  exports: [GradingModelsService, GradingModelAvailability],
})
export class GradingModelsModule {}
