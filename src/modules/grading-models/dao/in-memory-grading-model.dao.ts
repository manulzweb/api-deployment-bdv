import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { InMemoryStore } from '../../../common/utils/in-memory-store.js';
import type { GradingModelQueryDto } from '../dto/grading-model-query.dto.js';
import type {
  GradingModel,
  GradingModelVersion,
  VersionContent,
  VersionContentInput,
} from '../grading-models.types.js';
import {
  GradingModelDao,
  type NewGradingModel,
  type NewVersion,
  type VersionStatusChange,
} from './grading-model.dao.js';

const withIds = <T extends object>(rows: T[]): Array<T & { id: string }> =>
  rows.map((row) => ({ ...row, id: randomUUID() }));

/** The child rows of a version, each with a new id, as the Prisma DAO will insert them. */
function toStoredContent(content: VersionContentInput): VersionContent {
  return {
    ...content,
    components: withIds(content.components),
    promotionRules: withIds(content.promotionRules),
    riskRules: withIds(content.riskRules),
  };
}

/** Interim DAO until the module persists through Prisma, like IES and periods. */
@Injectable()
export class InMemoryGradingModelDao extends GradingModelDao {
  private readonly models = new InMemoryStore<GradingModel>();
  private readonly versions = new InMemoryStore<GradingModelVersion>();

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

  async findAllModels({
    modelType,
    search,
  }: GradingModelQueryDto): Promise<GradingModel[]> {
    const text = search?.toLowerCase() ?? '';
    return this.models
      .filter(
        (model) =>
          (modelType === undefined || model.modelType === modelType) &&
          `${model.code} ${model.name}`.toLowerCase().includes(text),
      )
      .sort((a, b) => a.code.localeCompare(b.code));
  }

  async createVersion(data: NewVersion): Promise<GradingModelVersion> {
    return this.versions.insert({ ...data, ...toStoredContent(data) });
  }

  async findVersionById(id: string): Promise<GradingModelVersion | null> {
    return this.versions.find((version) => version.id === id);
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
}
