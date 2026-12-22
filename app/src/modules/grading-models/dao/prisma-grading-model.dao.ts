import { Injectable } from '@nestjs/common';
import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import {
  AverageType,
  CutoffGradeType,
  EnglishMode,
  GradingModelType,
  GradingModelVersionStatus,
  MissingCutoffPolicy,
  Periodicity,
  RiskDimension,
  RiskLevel,
  RuleOperator,
  SingleGradeMode,
} from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { transactionClient } from '../../../database/transaction-client.js';
import { conflictOnDuplicate } from '../../../database/unique-conflict.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import type {
  GradingModel,
  GradingModelVersion,
  PromotionRule,
  VersionContentInput,
} from '../grading-models.types.js';
import {
  GradingModelDao,
  type GradingModelFilter,
  type NewGradingModel,
  type NewVersion,
  type VersionStatusChange,
} from './grading-model.dao.js';

/** Child rows read with every version, in the order the API returns them. */
const VERSION_INCLUDE = {
  cutoffConfig: true,
  singleGradeConfig: true,
  components: { orderBy: { position: 'asc' } },
  promotionRules: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
  riskRules: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
} satisfies Prisma.GradingModelVersionInclude;

type VersionRow = Prisma.GradingModelVersionGetPayload<{
  include: typeof VERSION_INCLUDE;
}>;

const duplicateCode = (code: string) =>
  `A grading model with code "${code}" already exists.`;

/** Grading models stored in `public`, with the child tables of each version. */
@Injectable()
export class PrismaGradingModelDao extends GradingModelDao {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async createModel(
    data: NewGradingModel,
    tx?: Transaction,
  ): Promise<GradingModel> {
    const row = await conflictOnDuplicate(
      transactionClient(this.prisma, tx).gradingModel.create({ data }),
      duplicateCode(data.code),
    );
    return toModel(row);
  }

  async findModelById(
    id: string,
    tx?: Transaction,
  ): Promise<GradingModel | null> {
    const row = await transactionClient(
      this.prisma,
      tx,
    ).gradingModel.findUnique({ where: { id } });
    return row && toModel(row);
  }

  async findModelByCode(
    code: string,
    tx?: Transaction,
  ): Promise<GradingModel | null> {
    const row = await transactionClient(this.prisma, tx).gradingModel.findFirst(
      { where: { code: { equals: code, mode: 'insensitive' } } },
    );
    return row && toModel(row);
  }

  async findAllModels(
    { modelType, search }: GradingModelFilter,
    { page, limit }: PaginationQueryDto,
  ): Promise<PageRows<GradingModel>> {
    const where: Prisma.GradingModelWhereInput = {
      modelType,
      ...(search && {
        OR: [
          { code: { contains: search, mode: 'insensitive' } },
          { name: { contains: search, mode: 'insensitive' } },
        ],
      }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.gradingModel.findMany({
        where,
        orderBy: [{ code: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.gradingModel.count({ where }),
    ]);
    return { data: rows.map(toModel), total };
  }

  async createVersion(
    data: NewVersion,
    tx?: Transaction,
  ): Promise<GradingModelVersion> {
    const { gradingModelId, version, sourceVersionId, status } = data;
    const row = await conflictOnDuplicate(
      transactionClient(this.prisma, tx).gradingModelVersion.create({
        data: {
          gradingModelId,
          version,
          sourceVersionId,
          status,
          publishedById: data.publishedById,
          publishedAt: data.publishedAt,
          ...toVersionColumns(data),
          ...toChildRows(data),
        },
        include: VERSION_INCLUDE,
      }),
      'A revision already exists for this grading model version.',
    );
    return toVersion(row);
  }

  async findVersionById(
    id: string,
    tx?: Transaction,
  ): Promise<GradingModelVersion | null> {
    const row = await transactionClient(
      this.prisma,
      tx,
    ).gradingModelVersion.findUnique({
      where: { id },
      include: VERSION_INCLUDE,
    });
    return row && toVersion(row);
  }

  async findVersionsByModels(
    gradingModelIds: string[],
  ): Promise<Map<string, GradingModelVersion[]>> {
    if (!gradingModelIds.length) return new Map();
    const byModel = new Map<string, GradingModelVersion[]>(
      gradingModelIds.map((id) => [id, []]),
    );
    const rows = await this.prisma.gradingModelVersion.findMany({
      where: { gradingModelId: { in: gradingModelIds } },
      include: VERSION_INCLUDE,
      orderBy: [{ gradingModelId: 'asc' }, { version: 'asc' }],
    });
    for (const row of rows)
      byModel.get(row.gradingModelId)?.push(toVersion(row));
    return byModel;
  }

  async findVersionsByModel(
    gradingModelId: string,
    tx?: Transaction,
  ): Promise<GradingModelVersion[]> {
    const rows = await transactionClient(
      this.prisma,
      tx,
    ).gradingModelVersion.findMany({
      where: { gradingModelId },
      include: VERSION_INCLUDE,
      orderBy: { version: 'asc' },
    });
    return rows.map(toVersion);
  }

  /**
   * Deletes the child rows of the DRAFT and creates them again. The database
   * refuses it for a PUBLISHED version (bdv_grading_model_parts_locked).
   */
  async replaceContent(
    id: string,
    content: VersionContentInput,
    tx?: Transaction,
  ): Promise<GradingModelVersion> {
    const client = transactionClient(this.prisma, tx);
    const versionId = { versionId: id };
    await client.gradingModelComponent.deleteMany({ where: versionId });
    await client.cutoffConfig.deleteMany({ where: versionId });
    await client.singleGradeConfig.deleteMany({ where: versionId });
    await client.promotionRule.deleteMany({ where: versionId });
    await client.riskRule.deleteMany({ where: versionId });

    const row = await client.gradingModelVersion.update({
      where: { id },
      data: { ...toVersionColumns(content), ...toChildRows(content) },
      include: VERSION_INCLUDE,
    });
    return toVersion(row);
  }

  async changeStatus(
    id: string,
    change: VersionStatusChange,
    tx?: Transaction,
  ): Promise<GradingModelVersion> {
    const row = await transactionClient(
      this.prisma,
      tx,
    ).gradingModelVersion.update({
      where: { id },
      data: change,
      include: VERSION_INCLUDE,
    });
    return toVersion(row);
  }

  async findGlobalPromotionRules(tx?: Transaction): Promise<PromotionRule[]> {
    const rows = await transactionClient(
      this.prisma,
      tx,
    ).promotionRule.findMany({
      where: { versionId: null },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map((rule) => ({
      id: rule.id,
      indicator: rule.indicator,
      operator: toOperator(rule.operator),
      value: toNumber(rule.value),
      blocking: rule.blocking,
    }));
  }
}

function toVersionColumns(content: VersionContentInput) {
  return {
    scaleMin: content.scaleMin,
    scaleMax: content.scaleMax,
    decimals: content.decimals,
    passingGrade: content.passingGrade,
    riskThreshold: content.riskThreshold,
    periodicity: content.periodicity,
    tracksAttendance: content.tracksAttendance,
    minAttendancePct: content.minAttendancePct,
    englishMode: content.englishMode,
    englishPassingGrade: content.englishPassingGrade,
    tracksMerits: content.tracksMerits,
    tracksFailedSubjects: content.tracksFailedSubjects,
    maxFailedSubjects: content.maxFailedSubjects,
  };
}

/** Nested creates of the configuration, components and rules of a version. */
function toChildRows({
  cutoffConfig,
  singleGradeConfig,
  components,
  promotionRules,
  riskRules,
}: VersionContentInput) {
  return {
    ...(cutoffConfig && {
      cutoffConfig: {
        create: { ...cutoffConfig, cutoffCount: components.length },
      },
    }),
    ...(singleGradeConfig && {
      singleGradeConfig: {
        create: { ...singleGradeConfig, gradeCount: components.length },
      },
    }),
    components: { create: components },
    promotionRules: { create: promotionRules },
    riskRules: { create: riskRules },
  };
}

const toNumber = (value: Prisma.Decimal): number => value.toNumber();
const toNullableNumber = (value: Prisma.Decimal | null): number | null =>
  value === null ? null : value.toNumber();

/** The operator of a rule is a VARCHAR; only the values of the enum are stored. */
function toOperator(value: string): RuleOperator {
  const operator = Object.values(RuleOperator).find((item) => item === value);
  if (!operator) throw new Error(`Unknown rule operator "${value}".`);
  return operator;
}

function toModel(row: Prisma.GradingModelGetPayload<object>): GradingModel {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    modelType: GradingModelType[row.modelType],
    active: row.active,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toVersion(row: VersionRow): GradingModelVersion {
  return {
    id: row.id,
    gradingModelId: row.gradingModelId,
    version: row.version,
    sourceVersionId: row.sourceVersionId,
    status: GradingModelVersionStatus[row.status],
    publishedById: row.publishedById,
    publishedAt: row.publishedAt,
    scaleMin: toNumber(row.scaleMin),
    scaleMax: toNumber(row.scaleMax),
    decimals: row.decimals,
    passingGrade: toNumber(row.passingGrade),
    riskThreshold: toNullableNumber(row.riskThreshold),
    periodicity: Periodicity[row.periodicity],
    tracksAttendance: row.tracksAttendance,
    minAttendancePct: toNullableNumber(row.minAttendancePct),
    englishMode: EnglishMode[row.englishMode],
    englishPassingGrade: toNullableNumber(row.englishPassingGrade),
    tracksMerits: row.tracksMerits,
    tracksFailedSubjects: row.tracksFailedSubjects,
    maxFailedSubjects: row.maxFailedSubjects,
    cutoffConfig: row.cutoffConfig && {
      gradeType: CutoffGradeType[row.cutoffConfig.gradeType],
      projectProgress: row.cutoffConfig.projectProgress,
      missingCutoffPolicy:
        MissingCutoffPolicy[row.cutoffConfig.missingCutoffPolicy],
    },
    singleGradeConfig: row.singleGradeConfig && {
      mode: SingleGradeMode[row.singleGradeConfig.mode],
      averageType: row.singleGradeConfig.averageType
        ? AverageType[row.singleGradeConfig.averageType]
        : null,
    },
    components: row.components.map((component) => ({
      id: component.id,
      position: component.position,
      name: component.name,
      weightPct: toNullableNumber(component.weightPct),
      required: component.required,
    })),
    promotionRules: row.promotionRules.map((rule) => ({
      id: rule.id,
      indicator: rule.indicator,
      operator: toOperator(rule.operator),
      value: toNumber(rule.value),
      blocking: rule.blocking,
    })),
    riskRules: row.riskRules.map((rule) => ({
      id: rule.id,
      dimension: RiskDimension[rule.dimension],
      indicator: rule.indicator,
      operator: toOperator(rule.operator),
      value: toNumber(rule.value),
      level: RiskLevel[rule.level],
      weight: toNullableNumber(rule.weight),
    })),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
