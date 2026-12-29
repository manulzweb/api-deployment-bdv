import { Injectable } from '@nestjs/common';
import { GradingModelAvailability } from '../../common/ports/grading-model-availability.js';
import type { Transaction } from '../../common/ports/transaction-runner.js';
import { GradingModelAssignmentDao } from './dao/grading-model-assignment.dao.js';

/** Tells the IES module whether an IES has a version in force (only PUBLISHED ones can be assigned). */
@Injectable()
export class AssignedGradingModelAvailability extends GradingModelAvailability {
  constructor(private readonly assignments: GradingModelAssignmentDao) {
    super();
  }

  hasPublishedModel(iesId: string, tx?: Transaction): Promise<boolean> {
    return this.assignments.existsForIes(iesId, tx);
  }
}
