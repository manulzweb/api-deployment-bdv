import type { Transaction } from '../../../common/ports/transaction-runner.js';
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
  abstract historyPage(
    student: Omit<RiskTarget, 'periodId'>,
    query: RiskHistoryQuery,
  ): Promise<PageRows<StoredAssessment>>;
  abstract load(
    target: RiskTarget,
    tx: Transaction,
  ): Promise<RiskContext | null>;
  abstract append(rows: StoredAssessment[], tx: Transaction): Promise<void>;
  abstract syncAlert(row: StoredAssessment, tx: Transaction): Promise<void>;
  abstract pending(): Promise<RiskJob[]>;
  abstract finish(job: RiskJob, tx: Transaction): Promise<void>;
}
