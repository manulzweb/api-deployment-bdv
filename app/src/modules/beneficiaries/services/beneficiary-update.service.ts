import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import { Role } from '../../../common/enums/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import {
  BENEFICIARY_AUDIT_ENTITY,
  type Beneficiary,
} from '../beneficiaries.types.js';
import {
  BeneficiaryDao,
  BeneficiaryNotFoundError,
} from '../dao/beneficiary.dao.js';
import type { UpdateBeneficiaryDto } from '../dto/update-beneficiary.dto.js';
import type { Enrollment } from '../rules/program-enrollment.js';
import { isSameEmail } from '../rules/same-email.js';
import { BeneficiaryAccessService } from './beneficiary-access.service.js';
import { BeneficiaryTransactions } from './beneficiary-transactions.service.js';
import { EnrollmentService } from './enrollment.service.js';
import { StudentAccountsService } from './student-accounts.service.js';
import { StudentInvitations } from './student-invitations.service.js';

type BeneficiaryChanges = Omit<UpdateBeneficiaryDto, 'reason'>;

/** Edits the data of a beneficiary and the account that depends on it. */
@Injectable()
export class BeneficiaryUpdateService {
  constructor(
    private readonly beneficiaryDao: BeneficiaryDao,
    private readonly access: BeneficiaryAccessService,
    private readonly enrollment: EnrollmentService,
    private readonly accounts: StudentAccountsService,
    private readonly transactions: BeneficiaryTransactions,
    private readonly audit: AuditLogger,
    private readonly invitations: StudentInvitations,
  ) {}

  /** Enrollment corrections are restricted to the Secretariat and preserve existing sheets. */
  async update(
    id: string,
    { reason, ...changes }: UpdateBeneficiaryDto,
    user: AuthUser,
  ): Promise<Beneficiary> {
    const current = await this.access.get(id, user);
    const correction = correctedEnrollment(current, changes);
    if (correction) {
      assertMayCorrectEnrollment(user);
      await this.enrollment.assertAccepted(correction);
    }
    if (changes.email && !isSameEmail(changes.email, current.email)) {
      await this.accounts.assertEmailIsAvailable(changes.email);
    }

    const { beneficiary, account } = await this.transactions.runInIes(
      current.iesId,
      async (tx) => {
        // Locked until commit: a concurrent edit waits, so the old values
        // audited here are exactly the ones this update replaces.
        const stored = await this.access.getForUpdate(id, user, tx);
        const updated = await this.save(id, changes, correction, tx);
        const syncedAccount = await this.accounts.sync(id, changes, tx);
        await this.audit.record(
          {
            userId: user.id,
            action: 'UPDATE',
            entity: BENEFICIARY_AUDIT_ENTITY,
            entityId: id,
            studentId: id,
            iesId: current.iesId,
            oldValue: pickChangedFields(stored, changes),
            newValue: pickChangedFields(updated, changes),
            reason,
          },
          tx,
        );
        return { beneficiary: updated, account: syncedAccount };
      },
    );
    // After the commit, like the registration: a student who has not chosen
    // a password yet gets a fresh invitation at the address now in force.
    if (account?.emailChanged && !account.hasPassword) {
      void this.invitations.sendAtCurrentEmail(account);
    }
    return beneficiary;
  }

  private async save(
    id: string,
    changes: BeneficiaryChanges,
    correction: Enrollment | null,
    tx: Transaction,
  ): Promise<Beneficiary> {
    if (correction) await this.enrollment.assertStillAccepted(correction, tx);
    const updated = await this.write(id, changes, tx);
    // Roll back if a concurrent edit changed the other half of the validated pair.
    if (
      correction &&
      (updated.programId !== correction.programId ||
        updated.currentSemester !== correction.currentSemester)
    ) {
      throw new ConflictException('Enrollment changed. Reload and retry.');
    }
    return updated;
  }

  /** Maps a missing tenant row to the same 404 as the initial scope lookup. */
  private async write(
    id: string,
    changes: BeneficiaryChanges,
    tx: Transaction,
  ): Promise<Beneficiary> {
    try {
      return await this.beneficiaryDao.update(id, changes, tx);
    } catch (error) {
      if (error instanceof BeneficiaryNotFoundError) {
        throw new NotFoundException(error.message);
      }
      throw error;
    }
  }
}

/** The enrollment after the edit, or null when the edit leaves it alone. */
function correctedEnrollment(
  current: Beneficiary,
  { programId, currentSemester }: BeneficiaryChanges,
): Enrollment | null {
  if (programId === undefined && currentSemester === undefined) return null;
  return {
    iesId: current.iesId,
    programId: programId ?? current.programId,
    currentSemester: currentSemester ?? current.currentSemester,
  };
}

function assertMayCorrectEnrollment(user: AuthUser): void {
  if (user.role !== Role.ADMIN)
    throw new ForbiddenException('Only administrators can correct enrollment.');
}

/** The fields the update touched, as they are in `beneficiary`. */
function pickChangedFields(
  beneficiary: Beneficiary,
  changes: BeneficiaryChanges,
): Partial<Beneficiary> {
  const fields = Object.keys(changes).filter(
    (key): key is keyof typeof changes => key in beneficiary,
  );
  return Object.fromEntries(fields.map((key) => [key, beneficiary[key]]));
}
