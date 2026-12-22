import fs from 'node:fs';
const p='src/modules/beneficiaries/beneficiaries.service.ts';
let s=fs.readFileSync(p,'utf8');
function rep(a,b){ if(!s.includes(a)) throw new Error('missing: '+a.slice(0,60)); s=s.replace(a,()=>b); }
rep("import { TenantTransactionRunner }","import { EventPublisher } from '../../common/ports/event-publisher.js';\nimport { TenantTransactionRunner }");
rep("import type {\n  Beneficiary,\n  BeneficiaryStatusChange,\n} from './beneficiaries.types.js';","import {\n  BENEFICIARY_REGISTERED_EVENT,\n  BENEFICIARY_STATUS_CHANGED_EVENT,\n  type Beneficiary,\n  type BeneficiaryRegisteredEvent,\n  type BeneficiaryStatusChange,\n  type BeneficiaryStatusChangedEvent,\n} from './beneficiaries.types.js';");
rep("    private readonly sessions: AuthContextCache = new NoAuthContextCache(),\n  ) {}","    private readonly sessions: AuthContextCache = new NoAuthContextCache(),\n    @Optional() private readonly events?: EventPublisher,\n  ) {}");
rep("    void this.inviteAtCurrentEmail(result.account);\n    return result.beneficiary;\n  }\n\n  /** Checks registration","    void this.inviteAtCurrentEmail(result.account);\n    await this.publishRegistered(result.beneficiary, user.id);\n    return result.beneficiary;\n  }\n\n  /** Checks registration");
rep("    return this.runInIes(current.iesId, async (tx) => {\n      const stored = await this.getAccessible(id, user, tx);\n      const from = statusStateOf(stored);","    const changed = await this.runInIes(current.iesId, async (tx) => {\n      const stored = await this.getAccessible(id, user, tx);\n      const from = statusStateOf(stored);");
rep("          reason,\n        },\n        tx,\n      );\n      return updated;\n    });\n  }\n\n  /** Advances `currentSemester`","          reason,\n        },\n        tx,\n      );\n      return { updated, previousStatus: from.status };\n    });\n    await this.publishStatusChanged(\n      changed.updated,\n      changed.previousStatus,\n      effectiveDate,\n      user.id,\n    );\n    return changed.updated;\n  }\n\n  /** Advances `currentSemester`");
rep("  /** Intersects the client filters with the scope of the shared policy. */",`  /** Announces the registration after the commit. */
  private async publishRegistered(
    beneficiary: Beneficiary,
    userId: string,
  ): Promise<void> {
    const event: BeneficiaryRegisteredEvent = {
      beneficiaryId: beneficiary.id,
      iesId: beneficiary.iesId,
      programId: beneficiary.programId,
      cohortYear: beneficiary.cohortYear,
      userId,
      occurredAt: new Date().toISOString(),
    };
    await this.publishSafely(BENEFICIARY_REGISTERED_EVENT, event);
  }

  private async publishStatusChanged(
    beneficiary: Beneficiary,
    from: BeneficiaryStatus,
    effectiveDate: string,
    userId: string,
  ): Promise<void> {
    const event: BeneficiaryStatusChangedEvent = {
      beneficiaryId: beneficiary.id,
      iesId: beneficiary.iesId,
      from,
      to: beneficiary.status,
      effectiveDate,
      userId,
      occurredAt: new Date().toISOString(),
    };
    await this.publishSafely(BENEFICIARY_STATUS_CHANGED_EVENT, event);
  }

  /**
   * The write is already committed, so a failing subscriber must not turn it
   * into an error; the sheets are also generated when a period opens.
   */
  private async publishSafely(name: string, event: object): Promise<void> {
    try {
      await this.events?.publish(name, event);
    } catch (error) {
      this.logger.error(\`Publishing \${name} failed: \${describeError(error)}\`);
    }
  }

  /** Intersects the client filters with the scope of the shared policy. */`);
fs.writeFileSync(p,s);
