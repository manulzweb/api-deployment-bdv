import { ClosureService } from './services/closure.service.js';
import { ClosureDao } from './dao/closure.dao.js';
import { Module } from '@nestjs/common';
import { TenantTransactionRunner } from '../../common/ports/tenant-transaction-runner.js';
import { PrismaTenantTransactionRunner } from '../../database/prisma-tenant-transaction-runner.js';
import { AcademicPeriodsModule } from '../academic-periods/academic-periods.module.js';
import { ActivityCatalogController } from './activity-catalog.controller.js';
import { CondonationPlansController } from './condonation-plans.controller.js';
import { ActivityCatalogDao } from './dao/activity-catalog.dao.js';
import { ActivityExecutionDao } from './dao/activity-execution.dao.js';
import { CondonationPlanDao } from './dao/condonation-plan.dao.js';
import { PlanVersionDao } from './dao/plan-version.dao.js';
import { PrismaActivityCatalogDao } from './dao/prisma-activity-catalog.dao.js';
import { PrismaActivityExecutionDao } from './dao/prisma-activity-execution.dao.js';
import { PrismaCondonationPlanDao } from './dao/prisma-condonation-plan.dao.js';
import { PrismaPlanVersionDao } from './dao/prisma-plan-version.dao.js';
import {
  AcademicPeriodsDirectory,
  PeriodDirectory,
} from './period-directory.js';
import { PlanExecutionController } from './plan-execution.controller.js';
import { PlanWorkflowController } from './plan-workflow.controller.js';
import { ActivityCatalogService } from './services/activity-catalog.service.js';
import { CondonationPlansService } from './services/condonation-plans.service.js';
import { PlanAccessService } from './services/plan-access.service.js';
import { PlanExecutionsService } from './services/plan-executions.service.js';
import { PlanWorkflowService } from './services/plan-workflow.service.js';

/**
 * Condonation plans (HU-15): proposal, review, execution, report and
 * evaluation. Plans live in the schema of each IES; the activity catalog is
 * shared in public.
 */
@Module({
  imports: [AcademicPeriodsModule],
  // ActivityCatalogController goes first: its route must match before `:id`.
  controllers: [
    ActivityCatalogController,
    CondonationPlansController,
    PlanWorkflowController,
    PlanExecutionController,
  ],
  providers: [
    ClosureService,
    ClosureDao,
    ActivityCatalogService,
    CondonationPlansService,
    PlanAccessService,
    PlanWorkflowService,
    PlanExecutionsService,
    { provide: CondonationPlanDao, useClass: PrismaCondonationPlanDao },
    { provide: PlanVersionDao, useClass: PrismaPlanVersionDao },
    { provide: ActivityExecutionDao, useClass: PrismaActivityExecutionDao },
    { provide: ActivityCatalogDao, useClass: PrismaActivityCatalogDao },
    { provide: PeriodDirectory, useClass: AcademicPeriodsDirectory },
    {
      provide: TenantTransactionRunner,
      useClass: PrismaTenantTransactionRunner,
    },
  ],
})
export class CondonationPlansModule {}
