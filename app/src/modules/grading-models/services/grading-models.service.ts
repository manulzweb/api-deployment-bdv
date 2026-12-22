import {
  invalidatingAfter,
  ReadCache,
} from '../../../common/ports/read-cache.js';
import { PassThroughReadCache } from '../../../common/utils/pass-through-caches.js';
import type { CreateVersionDto } from '../schemas/create-version.schema.js';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import type { Page } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import {
  GradingModelVersionStatus,
  Role,
} from '../../../common/enums/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import {
  TransactionRunner,
  type Transaction,
} from '../../../common/ports/transaction-runner.js';
import { GradingModelDao } from '../dao/grading-model.dao.js';
import type { CreateGradingModelDto } from '../dto/create-grading-model.dto.js';
import type { GradingModelQueryDto } from '../dto/grading-model-query.dto.js';
import type { UpdateVersionDto } from '../dto/update-version.dto.js';
import {
  GRADING_MODEL_AUDIT_ENTITY,
  GRADING_MODEL_VERSION_AUDIT_ENTITY,
  type GradingModel,
  type GradingModelVersionView,
  type GradingModelView,
  type PromotionRule,
} from '../grading-models.types.js';
import {
  GRADING_MODEL_TEMPLATES,
  type GradingModelTemplate,
} from '../rules/grading-model-templates.js';
import { toContentInput } from '../rules/version-content.input.js';
import { assertValidDraft } from '../rules/version-content.rules.js';
import { toPage } from '../../../common/utils/to-page.js';

const FIRST_VERSION = 1;

/**
 * The catalog lives in `public` and every IES may use any published model,
 * so only the Secretariat (ADMIN) edits it. An operator whose IES delegates
 * the configuration puts versions in force for its IES (assignments).
 */
export function assertCatalogEditor(user: AuthUser): void {
  if (user.role !== Role.ADMIN) {
    throw new ForbiddenException(
      'Only an administrator can edit the grading model catalog.',
    );
  }
}

/** Templates, registration, queries and editing of DRAFT versions. */
const GRADING_CACHE = 'grading-models';

@Injectable()
export class GradingModelsService {
  constructor(
    private readonly gradingModelDao: GradingModelDao,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogger,
    @Optional()
    private readonly cache: ReadCache = new PassThroughReadCache(),
  ) {}

  /** Registers a model with its version 1 as a DRAFT. */
  async create(
    dto: CreateGradingModelDto,
    user: AuthUser,
  ): Promise<GradingModelVersionView> {
    assertCatalogEditor(user);
    const { code, name, modelType } = dto;
    const content = toContentInput(dto);
    assertValidDraft(modelType, content);

    return invalidatingAfter(
      this.cache,
      GRADING_CACHE,
      this.transactions.run(async (tx) => {
        await this.assertCodeIsAvailable(code, tx);

        const model = await this.gradingModelDao.createModel(
          { code: code.toUpperCase(), name, modelType, active: true },
          tx,
        );
        const version = await this.gradingModelDao.createVersion(
          {
            ...content,
            gradingModelId: model.id,
            version: FIRST_VERSION,
            sourceVersionId: null,
            status: GradingModelVersionStatus.DRAFT,
            publishedById: null,
            publishedAt: null,
          },
          tx,
        );
        await this.audit.record(
          {
            userId: user.id,
            action: 'CREATE',
            entity: GRADING_MODEL_AUDIT_ENTITY,
            entityId: model.id,
            newValue: { model, version },
          },
          tx,
        );
        return { model, version };
      }),
    );
  }

  /** A revision never replaces the published version in place. */
  async revise(
    dto: CreateVersionDto,
    user: AuthUser,
  ): Promise<GradingModelVersionView> {
    assertCatalogEditor(user);
    return invalidatingAfter(
      this.cache,
      GRADING_CACHE,
      this.transactions.run(async (tx) => {
        const { model, version: source } = await this.findVersion(
          dto.sourceVersionId,
          tx,
        );
        const versions = await this.gradingModelDao.findVersionsByModel(
          model.id,
          tx,
        );
        if (
          source.status !== GradingModelVersionStatus.PUBLISHED ||
          versions.some((row) => row.version > source.version)
        ) {
          throw new ConflictException(
            'Only the latest published version can be revised.',
          );
        }
        const { id, components, promotionRules, riskRules, ...content } =
          withoutTimestamps(source);
        const version = await this.gradingModelDao.createVersion(
          {
            ...content,
            components: components.map(({ id: _id, ...item }) => item),
            promotionRules: promotionRules.map(({ id: _id, ...item }) => item),
            riskRules: riskRules.map(({ id: _id, ...item }) => item),
            version: source.version + 1,
            sourceVersionId: id,
            status: GradingModelVersionStatus.DRAFT,
            publishedAt: null,
            publishedById: null,
          },
          tx,
        );
        await this.audit.record(
          {
            userId: user.id,
            action: 'CREATE',
            entity: GRADING_MODEL_VERSION_AUDIT_ENTITY,
            entityId: version.id,
            newValue: version,
            reason: dto.reason,
          },
          tx,
        );
        return { model, version };
      }),
    );
  }

  /** One page of the catalog, each model with its versions. */
  findAll(query: GradingModelQueryDto): Promise<Page<GradingModelView>> {
    return this.cache.getOrLoad(
      {
        namespace: GRADING_CACHE,
        key: JSON.stringify(['list', query]),
        ttlSeconds: 600,
      },
      () => this.loadAll(query),
    );
  }

  private async loadAll({
    page,
    limit,
    ...filter
  }: GradingModelQueryDto): Promise<Page<GradingModelView>> {
    const { data, total } = await this.gradingModelDao.findAllModels(filter, {
      page,
      limit,
    });
    // One query for the versions of the whole page, not one per model.
    const versions = await this.gradingModelDao.findVersionsByModels(
      data.map((model) => model.id),
    );
    const views = data.map((model) => ({
      model,
      versions: versions.get(model.id) ?? [],
    }));
    return toPage(views, total, { page, limit });
  }

  /** Suggested starting points, paginated like every list. */
  findTemplates(pagination: PaginationQueryDto): Page<GradingModelTemplate> {
    const { page, limit } = pagination;
    const start = (page - 1) * limit;
    return toPage(
      GRADING_MODEL_TEMPLATES.slice(start, start + limit),
      GRADING_MODEL_TEMPLATES.length,
      pagination,
    );
  }

  async findModel(id: string): Promise<GradingModelView> {
    const model = await this.gradingModelDao.findModelById(id);
    if (!model) {
      throw new NotFoundException(`Grading model "${id}" does not exist.`);
    }
    return this.withVersions(model);
  }

  /** Returns global promotion rules shared across grading models (`versionId = null`). */
  findGlobalPromotionRules(tx?: Transaction): Promise<PromotionRule[]> {
    return this.gradingModelDao.findGlobalPromotionRules(tx);
  }

  async findVersion(
    id: string,
    tx?: Transaction,
  ): Promise<GradingModelVersionView> {
    const version = await this.gradingModelDao.findVersionById(id, tx);
    if (!version) {
      throw new NotFoundException(
        `Grading model version "${id}" does not exist.`,
      );
    }
    const model = await this.gradingModelDao.findModelById(
      version.gradingModelId,
      tx,
    );
    if (!model) {
      throw new NotFoundException(
        `Grading model "${version.gradingModelId}" does not exist.`,
      );
    }
    return { model, version };
  }

  /** Replaces the content of a DRAFT; a PUBLISHED version is frozen (409). */
  async updateDraft(
    id: string,
    dto: UpdateVersionDto,
    user: AuthUser,
  ): Promise<GradingModelVersionView> {
    assertCatalogEditor(user);
    const content = toContentInput(dto);

    return invalidatingAfter(
      this.cache,
      GRADING_CACHE,
      this.transactions.run(async (tx) => {
        const current = await this.findVersion(id, tx);
        assertIsDraft(current);
        assertValidDraft(current.model.modelType, content);

        const version = await this.gradingModelDao.replaceContent(
          id,
          content,
          tx,
        );
        await this.audit.record(
          {
            userId: user.id,
            action: 'UPDATE',
            entity: GRADING_MODEL_VERSION_AUDIT_ENTITY,
            entityId: id,
            oldValue: current.version,
            newValue: version,
          },
          tx,
        );
        return { model: current.model, version };
      }),
    );
  }

  private async withVersions(model: GradingModel): Promise<GradingModelView> {
    const versions = await this.gradingModelDao.findVersionsByModel(model.id);
    return { model, versions };
  }

  private async assertCodeIsAvailable(
    code: string,
    tx: Transaction,
  ): Promise<void> {
    const existing = await this.gradingModelDao.findModelByCode(code, tx);
    if (existing) {
      throw new ConflictException(
        `A grading model with code "${code.toUpperCase()}" already exists.`,
      );
    }
  }
}

/** Only a DRAFT can be edited or published. */
export function assertIsDraft({ version }: GradingModelVersionView): void {
  if (version.status !== GradingModelVersionStatus.DRAFT) {
    throw new ConflictException(
      `Version ${version.version} is ${version.status}: only a DRAFT can change. Create a new version instead.`,
    );
  }
}

function withoutTimestamps<T extends { createdAt: Date; updatedAt: Date }>({
  createdAt: _created,
  updatedAt: _updated,
  ...content
}: T) {
  return content;
}
