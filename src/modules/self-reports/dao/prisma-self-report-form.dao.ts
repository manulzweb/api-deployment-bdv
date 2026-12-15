import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service.js';
import type { SelfReportForm as SelfReportFormRow } from '../../../generated/prisma/client.js';
import { selfReportQuestionsSchema } from '../schemas/self-report-form.schema.js';
import type { SelfReportForm } from '../self-reports.types.js';
import {
  InvalidSelfReportFormError,
  SelfReportFormDao,
} from './self-report-form.dao.js';

/** Form versions of `public.self_report_forms`, shared by every IES. */
@Injectable()
export class PrismaSelfReportFormDao extends SelfReportFormDao {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findActive(): Promise<SelfReportForm[]> {
    const rows = await this.prisma.selfReportForm.findMany({
      where: { active: true },
      orderBy: { version: 'asc' },
    });
    return rows.map(toForm);
  }
}

/** The stored JSON is parsed, never cast: a malformed version is rejected. */
function toForm(row: SelfReportFormRow): SelfReportForm {
  const questions = selfReportQuestionsSchema.safeParse(row.questions);
  if (!questions.success) throw new InvalidSelfReportFormError(row.id);

  return {
    id: row.id,
    version: row.version,
    questions: questions.data,
    active: row.active,
    createdAt: row.createdAt,
  };
}
