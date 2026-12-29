import { Injectable, Logger, Optional } from '@nestjs/common';
import type { BeneficiaryStatus } from '../../../common/enums/index.js';
import { EventPublisher } from '../../../common/ports/event-publisher.js';
import { describeError } from '../../../common/utils/error-details.js';
import {
  BENEFICIARY_REGISTERED_EVENT,
  BENEFICIARY_STATUS_CHANGED_EVENT,
  type Beneficiary,
  type BeneficiaryRegisteredEvent,
  type BeneficiaryStatusChangedEvent,
} from '../beneficiaries.types.js';

/** Announces to other modules what already happened to a beneficiary. */
@Injectable()
export class BeneficiaryEvents {
  private readonly logger = new Logger(BeneficiaryEvents.name);

  constructor(@Optional() private readonly events?: EventPublisher) {}

  /** Call it after the commit. */
  async registered(beneficiary: Beneficiary, userId: string): Promise<void> {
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

  /** Call it after the commit, with the beneficiary in its new status. */
  async statusChanged(
    beneficiary: Beneficiary,
    change: { from: BeneficiaryStatus; effectiveDate: string; userId: string },
  ): Promise<void> {
    const event: BeneficiaryStatusChangedEvent = {
      beneficiaryId: beneficiary.id,
      iesId: beneficiary.iesId,
      from: change.from,
      to: beneficiary.status,
      effectiveDate: change.effectiveDate,
      userId: change.userId,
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
      this.logger.error(`Publishing ${name} failed: ${describeError(error)}`);
    }
  }
}
