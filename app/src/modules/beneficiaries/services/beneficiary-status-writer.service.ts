import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import {
  BENEFICIARY_AUDIT_ENTITY,
  type Beneficiary,
  type BeneficiaryStatusChange,
} from '../beneficiaries.types.js';
import {
  BeneficiaryDao,
  BeneficiaryNotFoundError,
  StaleBeneficiaryStatusError,
} from '../dao/beneficiary.dao.js';
import { statusStateOf } from '../rules/status-permissions.js';
import type { StatusState } from '../rules/status-transitions.js';

/** Stores an already authorized status change with its history and audit. */
@Injectable()
export class BeneficiaryStatusWriter {
  constructor(
    private readonly beneficiaryDao: BeneficiaryDao,
    private readonly audit: AuditLogger,
  ) {}

  async write(
    stored: Beneficiary,
    to: StatusState,
    change: { reason: string; effectiveDate: string; userId: string },
    tx: Transaction,
  ): Promise<Beneficiary> {
    const { reason, effectiveDate, userId } = change;
    const from = statusStateOf(stored);
    const updated = await this.save(
      stored.id,
      {
        previousStatus: from.status,
        previousCause: from.cause,
        newStatus: to.status,
        newCause: to.cause,
        reason,
        effectiveDate,
        changedById: userId,
      },
      tx,
    );
    await this.audit.record(
      {
        userId,
        action: 'STATUS_CHANGE',
        entity: BENEFICIARY_AUDIT_ENTITY,
        entityId: stored.id,
        studentId: stored.id,
        iesId: stored.iesId,
        oldValue: { status: from.status, cause: from.cause },
        newValue: { status: to.status, cause: to.cause, effectiveDate },
        reason,
      },
      tx,
    );
    return updated;
  }

  /** A status changed by a concurrent request answers 409, not a lost update. */
  private async save(
    id: string,
    change: BeneficiaryStatusChange,
    tx: Transaction,
  ): Promise<Beneficiary> {
    try {
      return await this.beneficiaryDao.changeStatus(id, change, tx);
    } catch (error) {
      if (error instanceof BeneficiaryNotFoundError) {
        throw new NotFoundException(error.message);
      }
      if (error instanceof StaleBeneficiaryStatusError) {
        throw new ConflictException(
          'The beneficiary status changed meanwhile; read it again and retry.',
        );
      }
      throw error;
    }
  }
}
