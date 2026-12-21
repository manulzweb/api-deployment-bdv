import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type { RiskPolicy } from '../risk.types.js';

export abstract class PolicyDao {
  abstract iesExists(iesId: string, tx: Transaction): Promise<boolean>;
  abstract find(
    iesId: string | null,
    tx: Transaction,
  ): Promise<RiskPolicy | null>;
  abstract store(
    iesId: string | null,
    settings: RiskPolicy,
    tx: Transaction,
  ): Promise<void>;
  abstract enqueue(iesId: string | null, tx: Transaction): Promise<number>;
}
