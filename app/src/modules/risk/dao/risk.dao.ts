import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type {
  BeneficiaryStatus,
  RiskDimension,
} from '../../../common/enums/index.js';
import type { PageRows } from '../../../common/dto/page.js';
import type { RiskHistoryQuery } from '../dto/risk.dto.js';
import type {
  RiskTarget,
  StoredAssessment,
  RiskRule,
  RiskPolicy,
} from '../risk.types.js';
import type { Sources } from '../rules/collect-signals.js';
export interface RiskContext {
  sources: Sources;
  versionId: string | null;
  globalRules: RiskRule[];
  versionRules: RiskRule[];
  globalPolicy?: RiskPolicy;
  localPolicy?: RiskPolicy;
  previous: StoredAssessment[];
}
export interface RiskJob extends RiskTarget {
  revision: string;
}

export abstract class RiskDao {
  abstract institutionOf(beneficiaryId: string): Promise<string | null>;
  abstract periodExists(periodId: string): Promise<boolean>;
  abstract current(target: RiskTarget): Promise<StoredAssessment[]>;
  /** `hidden` dimensions are left out of the page and of its total. */
  abstract historyPage(
    student: Omit<RiskTarget, 'periodId'>,
    query: RiskHistoryQuery,
    hidden: readonly RiskDimension[],
  ): Promise<PageRows<StoredAssessment>>;
  /** Current status of the beneficiary, to tell who is still followed up. */
  abstract statusOf(
    beneficiaryId: string,
    iesId: string,
  ): Promise<BeneficiaryStatus | null>;
  abstract load(
    target: RiskTarget & { includeClosed?: boolean },
    tx: Transaction,
  ): Promise<RiskContext | null>;
  abstract append(rows: StoredAssessment[], tx: Transaction): Promise<void>;
  /** `reasons` are critical observations that alert whatever the level. */
  abstract syncAlert(
    row: StoredAssessment,
    reasons: string[],
    tx: Transaction,
  ): Promise<void>;
  abstract pending(): Promise<RiskJob[]>;
  abstract finish(job: RiskJob, tx: Transaction): Promise<void>;
  /**
   * Counts a failed attempt, outside the rolled back transaction of the job,
   * and returns the attempts so far; null when a newer revision replaced it.
   */
  abstract fail(job: RiskJob, error: string): Promise<number | null>;
}
