import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import { BeneficiaryStatus } from '../../../common/enums/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import {
  BENEFICIARY_AUDIT_ENTITY,
  type Beneficiary,
} from '../beneficiaries.types.js';
import {
  DuplicateDocumentNumberException,
  IesNotReadyException,
} from '../beneficiary.errors.js';
import {
  BeneficiaryDao,
  DuplicateDocumentNumberError,
} from '../dao/beneficiary.dao.js';
import type { CreateBeneficiaryDto } from '../dto/create-beneficiary.dto.js';
import { BeneficiaryAccessService } from './beneficiary-access.service.js';
import { BeneficiaryEvents } from './beneficiary-events.service.js';
import { BeneficiaryTransactions } from './beneficiary-transactions.service.js';
import { EnrollmentService } from './enrollment.service.js';
import { StudentAccountsService } from './student-accounts.service.js';
import { StudentInvitations } from './student-invitations.service.js';

/** Initial status of every new beneficiary (functional design, section 5.1). */
const INITIAL_STATUS = BeneficiaryStatus.ACTIVE;

/**
 * Registers beneficiaries (HU-06). Public checks run outside the tenant
 * transaction; writes run inside it.
 */
@Injectable()
export class BeneficiaryRegistrationService {
  constructor(
    private readonly beneficiaryDao: BeneficiaryDao,
    private readonly access: BeneficiaryAccessService,
    private readonly enrollment: EnrollmentService,
    private readonly accounts: StudentAccountsService,
    private readonly transactions: BeneficiaryTransactions,
    private readonly audit: AuditLogger,
    private readonly invitations: StudentInvitations,
    private readonly events: BeneficiaryEvents,
  ) {}

  /** Registers an ACTIVE beneficiary in an IES within the user's scope. */
  async create(
    dto: CreateBeneficiaryDto,
    user: AuthUser,
  ): Promise<Beneficiary> {
    await this.validateRegistration(dto, user);

    const { beneficiary, account } = await this.transactions.runInIes(
      dto.iesId,
      async (tx) => {
        await this.enrollment.assertStillAccepted(dto, tx);
        const created = await this.insert(dto, user.id, tx);
        const createdAccount = await this.accounts.create(created, tx);
        await this.recordAudit(created, user.id, tx);
        return { beneficiary: created, account: createdAccount };
      },
    );
    // Not awaited: a slow mail server must not delay the registration nor
    // multiply its delay by each row of a bulk import.
    void this.invitations.sendAtCurrentEmail(account);
    await this.events.registered(beneficiary, user.id);
    return beneficiary;
  }

  /** Checks registration rules without creating a beneficiary or account. */
  async validateRegistration(
    dto: CreateBeneficiaryDto,
    user: AuthUser,
  ): Promise<void> {
    await this.access.assertIesAccess(user, dto.iesId);
    await this.enrollment.assertAccepted(dto);
    await this.assertIesIsReady(dto.iesId);
    await this.assertDocumentNumberIsAvailable(dto.documentNumber);
    await this.accounts.assertEmailIsAvailable(dto.email);
  }

  /**
   * The review must reject what the import would reject: an IES whose schema
   * the migration job has not created yet cannot store beneficiaries.
   */
  private async assertIesIsReady(iesId: string): Promise<void> {
    if (!(await this.beneficiaryDao.isIesReady(iesId))) {
      throw new IesNotReadyException(iesId);
    }
  }

  private async assertDocumentNumberIsAvailable(
    documentNumber: string,
  ): Promise<void> {
    if (await this.beneficiaryDao.isDocumentNumberRegistered(documentNumber)) {
      throw new DuplicateDocumentNumberException();
    }
  }

  /** The unique index still decides when two registrations race. */
  private async insert(
    dto: CreateBeneficiaryDto,
    userId: string,
    tx: Transaction,
  ): Promise<Beneficiary> {
    try {
      return await this.beneficiaryDao.create(
        {
          ...dto,
          status: INITIAL_STATUS,
          statusCause: null,
          changedById: userId,
        },
        tx,
      );
    } catch (error) {
      if (error instanceof DuplicateDocumentNumberError) {
        throw new DuplicateDocumentNumberException();
      }
      throw error;
    }
  }

  private async recordAudit(
    created: Beneficiary,
    userId: string,
    tx: Transaction,
  ): Promise<void> {
    await this.audit.record(
      {
        userId,
        action: 'CREATE',
        entity: BENEFICIARY_AUDIT_ENTITY,
        entityId: created.id,
        studentId: created.id,
        iesId: created.iesId,
        newValue: auditedRegistration(created),
      },
      tx,
    );
  }
}

/**
 * What the audit log keeps of a registration: the record and its academic
 * context. Name, document, email, phone and school stay in the beneficiary
 * record itself and are not copied into the log.
 */
function auditedRegistration(beneficiary: Beneficiary): object {
  return {
    id: beneficiary.id,
    iesId: beneficiary.iesId,
    programId: beneficiary.programId,
    currentSemester: beneficiary.currentSemester,
    admissionDate: beneficiary.admissionDate,
    cohortYear: beneficiary.cohortYear,
    status: beneficiary.status,
  };
}
