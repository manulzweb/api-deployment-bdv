import { randomUUID } from 'node:crypto';
import type { PageRows } from '../../src/common/dto/page.js';
import type { PaginationQueryDto } from '../../src/common/dto/pagination-query.dto.js';
import { InMemoryStore } from '../../src/common/utils/in-memory-store.js';
import {
  ClosedPeriodDao,
  type ClosedPeriod,
} from '../../src/modules/grading-models/dao/closed-period.dao.js';
import {
  GradingModelAssignmentDao,
  type AssignmentTarget,
  type NewAssignment,
} from '../../src/modules/grading-models/dao/grading-model-assignment.dao.js';
import {
  GradingModelDao,
  type GradingModelFilter,
  type NewGradingModel,
  type NewVersion,
  type VersionStatusChange,
} from '../../src/modules/grading-models/dao/grading-model.dao.js';
import type {
  GradingModel,
  GradingModelAssignment,
  GradingModelVersion,
  PromotionRule,
  VersionContent,
  VersionContentInput,
} from '../../src/modules/grading-models/grading-models.types.js';

const withIds = <T extends object>(rows: T[]): Array<T & { id: string }> =>
  rows.map((row) => ({ ...row, id: randomUUID() }));

/** Gives an id to each child row, as the database does. */
function toStoredContent(content: VersionContentInput): VersionContent {
  return {
    ...content,
    components: withIds(content.components),
    promotionRules: withIds(content.promotionRules),
    riskRules: withIds(content.riskRules),
  };
}

function pageOf<T>(
  rows: T[],
  { page, limit }: PaginationQueryDto,
): PageRows<T> {
  const start = (page - 1) * limit;
  return { data: rows.slice(start, start + limit), total: rows.length };
}

/** Grading models in memory, for tests without a database. */
export class InMemoryGradingModelDao extends GradingModelDao {
  private readonly models = new InMemoryStore<GradingModel>();
  private readonly versions = new InMemoryStore<GradingModelVersion>();
  private globalPromotionRules: PromotionRule[] = [];

  seedGlobalPromotionRules(rules: PromotionRule[]): void {
    this.globalPromotionRules = [...rules];
  }

  async createModel(data: NewGradingModel): Promise<GradingModel> {
    return this.models.insert(data);
  }

  async findModelById(id: string): Promise<GradingModel | null> {
    return this.models.find((model) => model.id === id);
  }

  async findModelByCode(code: string): Promise<GradingModel | null> {
    return this.models.find(
      (model) => model.code.toLowerCase() === code.toLowerCase(),
    );
  }

  async findAllModels(
    { modelType, search }: GradingModelFilter,
    pagination: PaginationQueryDto,
  ): Promise<PageRows<GradingModel>> {
    const text = search?.toLowerCase() ?? '';
    const matches = this.models
      .filter(
        (model) =>
          (modelType === undefined || model.modelType === modelType) &&
          `${model.code} ${model.name}`.toLowerCase().includes(text),
      )
      .sort((a, b) => a.code.localeCompare(b.code));
    return pageOf(matches, pagination);
  }

  async createVersion(data: NewVersion): Promise<GradingModelVersion> {
    return this.versions.insert({ ...data, ...toStoredContent(data) });
  }

  async findVersionById(id: string): Promise<GradingModelVersion | null> {
    return this.versions.find((version) => version.id === id);
  }

  async findVersionsByModels(
    gradingModelIds: string[],
  ): Promise<Map<string, GradingModelVersion[]>> {
    const entries = await Promise.all(
      gradingModelIds.map(
        async (id) => [id, await this.findVersionsByModel(id)] as const,
      ),
    );
    return new Map(entries);
  }

  async findVersionsByModel(
    gradingModelId: string,
  ): Promise<GradingModelVersion[]> {
    return this.versions
      .filter((version) => version.gradingModelId === gradingModelId)
      .sort((a, b) => a.version - b.version);
  }

  async replaceContent(
    id: string,
    content: VersionContentInput,
  ): Promise<GradingModelVersion> {
    return this.versions.update(id, toStoredContent(content));
  }

  async changeStatus(
    id: string,
    change: VersionStatusChange,
  ): Promise<GradingModelVersion> {
    return this.versions.update(id, change);
  }

  async findGlobalPromotionRules(): Promise<PromotionRule[]> {
    return [...this.globalPromotionRules];
  }
}

/** Assignments in memory, for tests without a database. */
export class InMemoryGradingModelAssignmentDao extends GradingModelAssignmentDao {
  records: { id: string; previousVersion: string; graded: boolean }[] = [];
  async realignOpenRecords() {
    return this.records;
  }
  private readonly store = new InMemoryStore<GradingModelAssignment>();

  async create(data: NewAssignment): Promise<GradingModelAssignment> {
    return this.store.insert(data);
  }

  async findById(id: string): Promise<GradingModelAssignment | null> {
    return this.store.find((assignment) => assignment.id === id);
  }

  async findByIes(
    iesId: string,
    pagination: PaginationQueryDto,
  ): Promise<PageRows<GradingModelAssignment>> {
    const matches = this.store
      .filter((assignment) => assignment.iesId === iesId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return pageOf(matches, pagination);
  }

  async findByTarget({
    iesId,
    programId,
  }: AssignmentTarget): Promise<GradingModelAssignment[]> {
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

interface StoredClosure extends ClosedPeriod {
  /** Null: closed for every IES. */
  iesId: string | null;
  startDate: Date;
}

/** Closed periods that a test declares, for tests without a database. */
export class InMemoryClosedPeriodDao extends ClosedPeriodDao {
  private closures: StoredClosure[] = [];

  /** Marks a period as closed, for every IES (`iesId: null`) or only one. */
  close(closure: StoredClosure): void {
    this.closures.push(closure);
  }

  async findStartingFrom({
    iesId,
    from,
  }: {
    iesId: string;
    from: Date;
  }): Promise<ClosedPeriod[]> {
    return this.closures
      .filter(
        (closure) =>
          closure.startDate >= from &&
          (closure.iesId === null || closure.iesId === iesId),
      )
      .sort((a, b) => a.startDate.getTime() - b.startDate.getTime())
      .map(({ id, code }) => ({ id, code }));
  }
}
