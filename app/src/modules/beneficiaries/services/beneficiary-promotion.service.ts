import { Injectable, NotFoundException } from '@nestjs/common';
import {
  BeneficiaryStatus,
  BeneficiaryStatusCause,
  type Role,
} from '../../../common/enums/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import {
  BENEFICIARY_AUDIT_ENTITY,
  type Beneficiary,
} from '../beneficiaries.types.js';
import { BeneficiaryDao } from '../dao/beneficiary.dao.js';
import {
  assertStatusTransition,
  statusStateOf,
} from '../rules/status-permissions.js';
import type { StatusState } from '../rules/status-transitions.js';
import { BeneficiaryStatusWriter } from './beneficiary-status-writer.service.js';

/** Where the promotion takes a student who completed the final semester. */
const GRADUATION: StatusState = {
  status: BeneficiaryStatus.GRADUATED,
  cause: BeneficiaryStatusCause.GRADUATION,
};

/** What a promotion does to a beneficiary, inside the caller's transaction. */
@Injectable()
export class BeneficiaryPromotionService {
  constructor(
    private readonly beneficiaryDao: BeneficiaryDao,
    private readonly writer: BeneficiaryStatusWriter,
    private readonly audit: AuditLogger,
  ) {}

  /** Where the student is now, which nobody can change until `tx` ends. */
  async lockPlacement(
    beneficiaryId: string,
    tx: Transaction,
  ): Promise<Pick<Beneficiary, 'currentSemester' | 'programId' | 'status'>> {
    const stored = await this.beneficiaryDao.findByIdForUpdate(
      beneficiaryId,
      tx,
    );
    if (!stored) throw notFound(beneficiaryId);
    const { currentSemester, programId, status } = stored;
    return { currentSemester, programId, status };
  }

  async advanceSemester(
    params: {
      beneficiaryId: string;
      newSemester: number;
      reason: string | null;
      userId: string;
    },
    tx: Transaction,
  ): Promise<Beneficiary> {
    const stored = await this.getStored(params.beneficiaryId, tx);
    const updated = await this.beneficiaryDao.updateSemester(
      params.beneficiaryId,
      params.newSemester,
      tx,
    );
    await this.audit.record(
      {
        userId: params.userId,
        action: 'UPDATE',
        entity: BENEFICIARY_AUDIT_ENTITY,
        entityId: updated.id,
        studentId: updated.id,
        iesId: updated.iesId,
        oldValue: { currentSemester: stored.currentSemester },
        newValue: { currentSemester: updated.currentSemester },
        reason: params.reason,
      },
      tx,
    );
    return updated;
  }

  /** Transitions an ACTIVE beneficiary to GRADUATED on completing the final semester. */
  async graduate(
    params: {
      role: Role;
      beneficiaryId: string;
      reason: string;
      effectiveDate: string;
      userId: string;
    },
    tx: Transaction,
  ): Promise<Beneficiary> {
    const stored = await this.getStored(params.beneficiaryId, tx);
    assertStatusTransition(statusStateOf(stored), GRADUATION, {
      role: params.role,
      viaPromotion: true,
    });
    return this.writer.write(stored, GRADUATION, params, tx);
  }

  private async getStored(id: string, tx: Transaction): Promise<Beneficiary> {
    const stored = await this.beneficiaryDao.findById(id, tx);
    if (!stored) throw notFound(id);
    return stored;
  }
}

function notFound(id: string): NotFoundException {
  return new NotFoundException(`Beneficiary "${id}" does not exist.`);
}
