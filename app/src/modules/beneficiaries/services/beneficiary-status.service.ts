import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import type { Beneficiary } from '../beneficiaries.types.js';
import type { UpdateBeneficiaryStatusDto } from '../dto/update-beneficiary-status.dto.js';
import {
  assertStatusTransition,
  statusStateOf,
} from '../rules/status-permissions.js';
import type { StatusState } from '../rules/status-transitions.js';
import { BeneficiaryAccessService } from './beneficiary-access.service.js';
import { BeneficiaryEvents } from './beneficiary-events.service.js';
import { BeneficiaryStatusWriter } from './beneficiary-status-writer.service.js';
import { BeneficiaryTransactions } from './beneficiary-transactions.service.js';

/** Status changes requested by a user (functional design, section 5.1). */
@Injectable()
export class BeneficiaryStatusService {
  constructor(
    private readonly access: BeneficiaryAccessService,
    private readonly transactions: BeneficiaryTransactions,
    private readonly writer: BeneficiaryStatusWriter,
    private readonly events: BeneficiaryEvents,
  ) {}

  /** Applies a status transition of section 5.1 and keeps its history. */
  async updateStatus(
    id: string,
    { status, cause, reason, effectiveDate }: UpdateBeneficiaryStatusDto,
    user: AuthUser,
  ): Promise<Beneficiary> {
    const target: StatusState = { status, cause: cause ?? null };
    const current = await this.access.get(id, user);
    assertStatusTransition(statusStateOf(current), target, user);

    const change = { reason, effectiveDate, userId: user.id };
    const { updated, from } = await this.transactions.runInIes(
      current.iesId,
      async (tx) => {
        const stored = await this.access.get(id, user, tx);
        assertStatusTransition(statusStateOf(stored), target, user);
        return {
          updated: await this.writer.write(stored, target, change, tx),
          from: stored.status,
        };
      },
    );
    await this.events.statusChanged(updated, {
      from,
      effectiveDate,
      userId: user.id,
    });
    return updated;
  }
}
