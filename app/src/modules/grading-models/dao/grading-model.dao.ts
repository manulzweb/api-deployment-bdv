import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type { BaseEntity } from '../../../common/entities/base.entity.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type {
  GradingModel,
  GradingModelVersion,
  PromotionRule,
  VersionContent,
  VersionContentInput,
} from '../grading-models.types.js';

/** Filters of the model list. */
export interface GradingModelFilter {
  modelType?: GradingModel['modelType'];
  /** Matches the code or the name, ignoring case. */
  search?: string;
}

export type NewGradingModel = Omit<GradingModel, keyof BaseEntity>;

export type NewVersion = Omit<
  GradingModelVersion,
  keyof BaseEntity | keyof VersionContent
> &
  VersionContentInput;

/** Status and publication data of a version: the only fields that change once it is stored. */
export type VersionStatusChange = Pick<
  GradingModelVersion,
  'status' | 'publishedById' | 'publishedAt'
>;

/** Grading models and their versions, with the child rows of each version. */
export abstract class GradingModelDao {
  abstract createModel(
    data: NewGradingModel,
    tx?: Transaction,
  ): Promise<GradingModel>;
  abstract findModelById(
    id: string,
    tx?: Transaction,
  ): Promise<GradingModel | null>;
  /** Compares the code ignoring case. */
  abstract findModelByCode(
    code: string,
    tx?: Transaction,
  ): Promise<GradingModel | null>;
  /** Returns one page of the matches, sorted by code. */
  abstract findAllModels(
    filter: GradingModelFilter,
    pagination: PaginationQueryDto,
  ): Promise<PageRows<GradingModel>>;

  /** Stores a version and gives an id to each component and rule. */
  abstract createVersion(
    data: NewVersion,
    tx?: Transaction,
  ): Promise<GradingModelVersion>;
  abstract findVersionById(
    id: string,
    tx?: Transaction,
  ): Promise<GradingModelVersion | null>;
  /** Returns the versions of a model, oldest first. */
  abstract findVersionsByModel(
    gradingModelId: string,
    tx?: Transaction,
  ): Promise<GradingModelVersion[]>;
  /** Versions of several models in one query, oldest first, by model id. */
  abstract findVersionsByModels(
    gradingModelIds: string[],
  ): Promise<Map<string, GradingModelVersion[]>>;
  /** Replaces the content of a version, child rows included. */
  abstract replaceContent(
    id: string,
    content: VersionContentInput,
    tx?: Transaction,
  ): Promise<GradingModelVersion>;
  abstract changeStatus(
    id: string,
    change: VersionStatusChange,
    tx?: Transaction,
  ): Promise<GradingModelVersion>;
  /** Global promotion rules (`versionId` is null), oldest first. */
  abstract findGlobalPromotionRules(tx?: Transaction): Promise<PromotionRule[]>;
}
