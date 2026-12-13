import { Injectable } from '@nestjs/common';
import { InMemoryStore } from '../../../common/utils/in-memory-store.js';
import type { GradingModelAssignment } from '../grading-models.types.js';
import {
  GradingModelAssignmentDao,
  type NewAssignment,
} from './grading-model-assignment.dao.js';

/** Interim DAO until the module persists through Prisma, like IES and periods. */
@Injectable()
export class InMemoryGradingModelAssignmentDao extends GradingModelAssignmentDao {
  private readonly store = new InMemoryStore<GradingModelAssignment>();

  async create(data: NewAssignment): Promise<GradingModelAssignment> {
    return this.store.insert(data);
  }

  async findByIes(iesId: string): Promise<GradingModelAssignment[]> {
    return this.store
      .filter((assignment) => assignment.iesId === iesId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async findByTarget({
    iesId,
    programId,
  }: {
    iesId: string;
    programId: string | null;
  }): Promise<GradingModelAssignment[]> {
    return this.store.filter(
      (assignment) =>
        assignment.iesId === iesId && assignment.programId === programId,
    );
  }

  async existsForIes(iesId: string): Promise<boolean> {
    return this.store.find((assignment) => assignment.iesId === iesId) !== null;
  }

  async setEndPeriod(
    id: string,
    toPeriodId: string,
  ): Promise<GradingModelAssignment> {
    return this.store.update(id, { toPeriodId });
  }
}
