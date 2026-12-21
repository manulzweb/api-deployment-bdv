import { Injectable, NotFoundException } from '@nestjs/common';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import {
  TransactionRunner,
  type Transaction,
} from '../../../common/ports/transaction-runner.js';
import { PolicyDao } from '../dao/policy.dao.js';
import { baseline, initialPolicy } from '../rules/risk-defaults.js';
import { riskPolicySchema } from '../schemas/risk-policy.schema.js';

/** Administrative changes are audited and queue open records in the same transaction. */
@Injectable()
export class RiskPolicyService {
  constructor(
    private readonly policies: PolicyDao,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogger,
  ) {}
  private async assertScope(iesId: string | null, tx: Transaction) {
    if (iesId !== null && !(await this.policies.iesExists(iesId, tx)))
      throw new NotFoundException('Institution not found.');
  }
  read(iesId: string | null) {
    return this.transactions.run(async (tx) => {
      await this.assertScope(iesId, tx);
      return {
        baseline,
        global: (await this.policies.find(null, tx)) ?? initialPolicy,
        local: iesId ? await this.policies.find(iesId, tx) : null,
      };
    });
  }
  configure(
    iesId: string | null,
    input: unknown,
    reason: string,
    userId: string | null = null,
  ) {
    const policy = riskPolicySchema.parse(input);
    return this.transactions.run(async (tx) => {
      await this.assertScope(iesId, tx);
      const previous = await this.policies.find(iesId, tx);
      await this.policies.store(iesId, policy, tx);
      const queued = await this.policies.enqueue(iesId, tx);
      await this.audit.record(
        {
          userId,
          entity: 'risk_policies',
          entityId: iesId ?? 'global',
          iesId: iesId ?? undefined,
          action: previous ? 'UPDATE' : 'CREATE',
          oldValue: previous,
          newValue: policy,
          reason,
        },
        tx,
      );
      return { queued };
    });
  }
}
