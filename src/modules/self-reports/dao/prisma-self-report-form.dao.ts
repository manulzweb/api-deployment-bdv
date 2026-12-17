import { Injectable } from '@nestjs/common';
import type { PageRows } from '../../../common/dto/page.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { transactionClient } from '../../../database/transaction-client.js';
import {
  Prisma,
  type SelfReportForm as SelfReportFormRow,
} from '../../../generated/prisma/client.js';
import {
  storedFormQuestionsSchema,
  trendBandsSchema,
  type StoredFormQuestion,
} from '../schemas/self-report-form.schema.js';
import type {
  SelfReportForm,
  SelfReportFormQuestion,
} from '../self-reports.types.js';
import {
  ConcurrentSelfReportFormError,
  InvalidSelfReportFormError,
  SelfReportFormDao,
  type NewSelfReportFormVersion,
} from './self-report-form.dao.js';

/** Form versions of `public.self_report_forms`, shared by every IES. */
@Injectable()
export class PrismaSelfReportFormDao extends SelfReportFormDao {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findCurrent(tx?: Transaction): Promise<SelfReportForm | null> {
    const row = await transactionClient(
      this.prisma,
      tx,
    ).selfReportForm.findFirst({
      where: { active: true },
      orderBy: { version: 'desc' },
    });
    return row ? toForm(row) : null;
  }

  async findById(id: string): Promise<SelfReportForm | null> {
    const row = await this.prisma.selfReportForm.findUnique({ where: { id } });
    return row ? toForm(row) : null;
  }

  async findPage({
    page,
    limit,
    active,
  }: {
    page: number;
    limit: number;
    active?: boolean | undefined;
  }): Promise<PageRows<SelfReportForm>> {
    const where = active === undefined ? {} : { active };
    const [rows, total] = await Promise.all([
      this.prisma.selfReportForm.findMany({
        where,
        orderBy: { version: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.selfReportForm.count({ where }),
    ]);
    return { data: rows.map(toForm), total };
  }

  async create(
    { questions, trendBands }: NewSelfReportFormVersion,
    tx: Transaction,
  ): Promise<SelfReportForm> {
    const client = transactionClient(this.prisma, tx);
    const { _max } = await client.selfReportForm.aggregate({
      _max: { version: true },
    });
    try {
      await client.selfReportForm.updateMany({
        where: { active: true },
        data: { active: false },
      });
      const row = await client.selfReportForm.create({
        data: {
          version: (_max.version ?? 0) + 1,
          questions: questions.map(toStoredQuestion),
          trendBands: trendBands
            ? trendBands.map(({ trend, minimum }) => ({ trend, minimum }))
            : Prisma.DbNull,
          active: true,
        },
      });
      return toForm(row);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConcurrentSelfReportFormError();
      }
      throw error;
    }
  }
}

/**
 * The stored JSON is parsed, never cast. Questions in another format (the
 * versions of old seeds) make a legacy version: readable, not answerable.
 */
function toForm(row: SelfReportFormRow): SelfReportForm {
  const questions = storedFormQuestionsSchema.safeParse(row.questions);
  return {
    id: row.id,
    version: row.version,
    active: row.active,
    createdAt: row.createdAt,
    trendBands: readBands(row),
    legacy: !questions.success,
    questions: questions.success ? questions.data.map(fromStoredQuestion) : [],
  };
}

/** The copy a version keeps of one bank question. */
function toStoredQuestion(
  question: SelfReportFormQuestion,
): StoredFormQuestion {
  return {
    questionId: question.id,
    code: question.code,
    text: question.text,
    responseType: question.responseType,
    required: question.required,
    scored: question.scored,
    displayOrder: question.displayOrder,
    conditionOptionId: question.conditionOptionId,
    options: question.options.map(
      ({ id, label, value, score, displayOrder }) => ({
        id,
        label,
        value,
        score,
        displayOrder,
      }),
    ),
  };
}

function fromStoredQuestion({
  questionId,
  options,
  ...question
}: StoredFormQuestion): SelfReportFormQuestion {
  return {
    ...question,
    id: questionId,
    options: options.map((option) => ({ ...option, questionId })),
  };
}

function readBands(row: SelfReportFormRow): SelfReportForm['trendBands'] {
  if (row.trendBands === null) return null;
  const bands = trendBandsSchema.safeParse(row.trendBands);
  if (!bands.success) throw new InvalidSelfReportFormError(row.id);
  return bands.data;
}
