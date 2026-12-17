import { Injectable } from '@nestjs/common';
import type { PageRows } from '../../../common/dto/page.js';
import { PrismaService } from '../../../database/prisma.service.js';
import type {
  Prisma,
  SelfReportOption as OptionRow,
  SelfReportQuestion as QuestionRow,
} from '../../../generated/prisma/client.js';
import type { SelfReportQuestion } from '../self-reports.types.js';
import { SelfReportQuestionDao } from './self-report-question.dao.js';

const WITH_OPTIONS = {
  options: { orderBy: { displayOrder: 'asc' } },
} satisfies Prisma.SelfReportQuestionInclude;

/** The question bank of public, with the options of each question. */
@Injectable()
export class PrismaSelfReportQuestionDao extends SelfReportQuestionDao {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findPage({
    page,
    limit,
  }: {
    page: number;
    limit: number;
  }): Promise<PageRows<SelfReportQuestion>> {
    const [rows, total] = await Promise.all([
      this.prisma.selfReportQuestion.findMany({
        include: WITH_OPTIONS,
        orderBy: { displayOrder: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.selfReportQuestion.count(),
    ]);
    return { data: rows.map(toQuestion), total };
  }

  async findById(id: string): Promise<SelfReportQuestion | null> {
    const row = await this.prisma.selfReportQuestion.findUnique({
      where: { id },
      include: WITH_OPTIONS,
    });
    return row ? toQuestion(row) : null;
  }

  async findAll(): Promise<SelfReportQuestion[]> {
    const rows = await this.prisma.selfReportQuestion.findMany({
      include: WITH_OPTIONS,
      orderBy: { displayOrder: 'asc' },
    });
    return rows.map(toQuestion);
  }
}

function toQuestion(
  row: QuestionRow & { options: OptionRow[] },
): SelfReportQuestion {
  return {
    id: row.id,
    code: row.code,
    text: row.text,
    responseType: row.responseType,
    required: row.required,
    scored: row.scored,
    displayOrder: row.displayOrder,
    conditionOptionId: row.conditionOptionId,
    options: row.options.map((option) => ({
      id: option.id,
      questionId: option.questionId,
      label: option.label,
      value: option.value,
      score: option.score === null ? null : option.score.toNumber(),
      displayOrder: option.displayOrder,
    })),
  };
}
