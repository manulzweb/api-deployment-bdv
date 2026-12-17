import {
  InternalServerErrorException,
  Injectable,
  Logger,
} from '@nestjs/common';
import type { PageRows } from '../../../common/dto/page.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import {
  InvalidSelfReportFormError,
  SelfReportFormDao,
} from '../dao/self-report-form.dao.js';
import type { SelfReportForm } from '../self-reports.types.js';

/**
 * Form versions, each with the questions it was published with. A stored
 * version that cannot be read (malformed bands) is a data defect: it
 * answers 500 with a generic message, and the log names only the form id,
 * never questions or answers.
 */
@Injectable()
export class SelfReportFormCatalog {
  private readonly logger = new Logger(SelfReportFormCatalog.name);

  constructor(private readonly forms: SelfReportFormDao) {}

  /** The version students answer now, or null when none is active. */
  current(tx?: Transaction): Promise<SelfReportForm | null> {
    return this.read(this.forms.findCurrent(tx));
  }

  byId(id: string): Promise<SelfReportForm | null> {
    return this.read(this.forms.findById(id));
  }

  /** Versions, newest first; `active` keeps only the active ones (or not). */
  page(query: {
    page: number;
    limit: number;
    active?: boolean | undefined;
  }): Promise<PageRows<SelfReportForm>> {
    return this.read(this.forms.findPage(query));
  }

  /** The versions answered by these reports, by id. */
  async byIds(ids: string[]): Promise<Map<string, SelfReportForm>> {
    const forms = await Promise.all(
      [...new Set(ids)].map((id) => this.byId(id)),
    );
    const found = forms.filter((form) => form !== null);
    return new Map(found.map((form) => [form.id, form]));
  }

  private async read<T>(work: Promise<T>): Promise<T> {
    try {
      return await work;
    } catch (error) {
      throw this.translate(error);
    }
  }

  private translate(error: unknown): unknown {
    if (!(error instanceof InvalidSelfReportFormError)) return error;
    this.logger.error(error.message);
    return new InternalServerErrorException(
      'The stored self-report form could not be read.',
    );
  }
}
