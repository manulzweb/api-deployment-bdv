import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../common/decorators/index.js';
import type { Page } from '../../common/dto/page.js';
import { BeneficiaryStatus } from '../../common/enums/index.js';
import { AuditLogger } from '../../common/ports/audit-logger.js';
import {
  TransactionRunner,
  type Transaction,
} from '../../common/ports/transaction-runner.js';
import { toPage } from '../../common/utils/to-page.js';
import { ScopeService } from '../auth/index.js';
import type {
  Beneficiary,
  BeneficiaryStatusChange,
} from './beneficiaries.types.js';
import {
  BeneficiaryDao,
  DuplicateDocumentNumberError,
  StaleBeneficiaryStatusError,
  type BeneficiaryFilter,
} from './dao/beneficiary.dao.js';
import type { BeneficiaryQueryDto } from './dto/beneficiary-query.dto.js';
import type { CreateBeneficiaryDto } from './dto/create-beneficiary.dto.js';
import type { UpdateBeneficiaryStatusDto } from './dto/update-beneficiary-status.dto.js';
import type { UpdateBeneficiaryDto } from './dto/update-beneficiary.dto.js';
import { DuplicateDocumentNumberException } from './beneficiary.errors.js';
import { IesDirectory } from './ies-directory.js';
import { ProgramDirectory } from './program-directory.js';
import { isAllowedStatusTransition } from './rules/status-transitions.js';

const AUDIT_ENTITY = 'beneficiary';

/** Initial status of every new beneficiary (functional design, section 5.1). */
const INITIAL_STATUS = BeneficiaryStatus.ACTIVE;

/**
 * Registration and management of beneficiaries (HU-06). Every operation is
 * limited to the IES the user may reach: outside it the answer is 404.
 */
@Injectable()
export class BeneficiariesService {
  constructor(
    private readonly beneficiaryDao: BeneficiaryDao,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogger,
    private readonly scope: ScopeService,
    private readonly iesDirectory: IesDirectory,
    private readonly programs: ProgramDirectory,
  ) {}

  /** Registers an ACTIVE beneficiary in an IES within the user's scope. */
  async create(
    dto: CreateBeneficiaryDto,
    user: AuthUser,
  ): Promise<Beneficiary> {
    await this.scope.assertIesAccess(user, dto.iesId);

    return this.transactions.run(async (tx) => {
      await this.assertEnrollmentTarget(dto, tx);
      await this.assertDocumentNumberIsAvailable(dto.documentNumber, tx);

      const created = await this.insert(dto, tx);
      await this.audit.record(
        {
          userId: user.id,
          action: 'CREATE',
          entity: AUDIT_ENTITY,
          entityId: created.id,
          iesId: created.iesId,
          newValue: auditedRegistration(created),
        },
        tx,
      );
      return created;
    });
  }

  /** Lists the beneficiaries of the user's scope; client filters only narrow it. */
  async findAll(
    { page, limit, ...filters }: BeneficiaryQueryDto,
    user: AuthUser,
  ): Promise<Page<Beneficiary>> {
    const scoped = this.restrictToScope(filters, user);
    if (!scoped) return toPage([], 0, { page, limit });

    const { data, total } = await this.beneficiaryDao.findAll(scoped, {
      page,
      limit,
    });
    return toPage(data, total, { page, limit });
  }

  async findOne(id: string, user: AuthUser): Promise<Beneficiary> {
    return this.getAccessible(id, user);
  }

  /** Edits the personal data and audits the previous and new values. */
  update(
    id: string,
    dto: UpdateBeneficiaryDto,
    user: AuthUser,
  ): Promise<Beneficiary> {
    return this.transactions.run(async (tx) => {
      const current = await this.getAccessible(id, user, tx);
      const updated = await this.beneficiaryDao.update(id, dto, tx);

      await this.audit.record(
        {
          userId: user.id,
          action: 'UPDATE',
          entity: AUDIT_ENTITY,
          entityId: id,
          iesId: current.iesId,
          oldValue: pickChangedFields(current, dto),
          newValue: pickChangedFields(updated, dto),
        },
        tx,
      );
      return updated;
    });
  }

  /** Applies a status transition of section 5.1 and keeps its history. */
  updateStatus(
    id: string,
    { status, reason, effectiveDate }: UpdateBeneficiaryStatusDto,
    user: AuthUser,
  ): Promise<Beneficiary> {
    return this.transactions.run(async (tx) => {
      const current = await this.getAccessible(id, user, tx);
      assertStatusTransition(current.status, status);

      const updated = await this.saveStatus(
        id,
        {
          previousStatus: current.status,
          newStatus: status,
          reason,
          effectiveDate,
          changedById: user.id,
        },
        tx,
      );
      await this.audit.record(
        {
          userId: user.id,
          action: 'STATUS_CHANGE',
          entity: AUDIT_ENTITY,
          entityId: id,
          iesId: current.iesId,
          oldValue: { status: current.status },
          newValue: { status, effectiveDate },
          reason,
        },
        tx,
      );
      return updated;
    });
  }

  /**
   * Intersects the client filters with the scope of the shared policy
   * (`ScopeService.filterFor`). This module only adds the intersection:
   * null when nothing can match, such as an operator asking for another IES
   * or a student scope, which has no list of beneficiaries.
   */
  private restrictToScope(
    filters: BeneficiaryFilter,
    user: AuthUser,
  ): BeneficiaryFilter | null {
    const { iesId, studentId } = this.scope.filterFor(user);
    if (studentId !== undefined) return null;
    if (iesId === undefined) return filters;
    if (filters.iesId !== undefined && filters.iesId !== iesId) return null;
    return { ...filters, iesId };
  }

  /** A status changed by a concurrent request answers 409, not a lost update. */
  private async saveStatus(
    id: string,
    change: BeneficiaryStatusChange,
    tx: Transaction,
  ): Promise<Beneficiary> {
    try {
      return await this.beneficiaryDao.changeStatus(id, change, tx);
    } catch (error) {
      if (error instanceof StaleBeneficiaryStatusError) {
        throw new ConflictException(
          'The beneficiary status changed meanwhile; read it again and retry.',
        );
      }
      throw error;
    }
  }

  /** Answers 404 when it does not exist or is outside the user's scope. */
  private async getAccessible(
    id: string,
    user: AuthUser,
    tx?: Transaction,
  ): Promise<Beneficiary> {
    const beneficiary = await this.beneficiaryDao.findById(id, tx);
    if (!beneficiary) {
      throw new NotFoundException(`Beneficiary "${id}" does not exist.`);
    }

    await this.scope.assertStudentAccess(user, beneficiary);
    return beneficiary;
  }

  /** The IES must exist and the program must belong to it. */
  private async assertEnrollmentTarget(
    { iesId, programId }: CreateBeneficiaryDto,
    tx: Transaction,
  ): Promise<void> {
    if (!(await this.iesDirectory.exists(iesId, tx))) {
      throw new NotFoundException(`IES "${iesId}" does not exist.`);
    }

    const program = await this.programs.findById(programId, tx);
    if (program?.iesId !== iesId) {
      throw new NotFoundException(
        `Program "${programId}" does not exist in IES "${iesId}".`,
      );
    }
  }

  private async assertDocumentNumberIsAvailable(
    documentNumber: string,
    tx: Transaction,
  ): Promise<void> {
    if (
      await this.beneficiaryDao.isDocumentNumberRegistered(documentNumber, tx)
    ) {
      throw new DuplicateDocumentNumberException();
    }
  }

  /** The unique index still decides when two registrations race. */
  private async insert(
    dto: CreateBeneficiaryDto,
    tx: Transaction,
  ): Promise<Beneficiary> {
    try {
      return await this.beneficiaryDao.create(
        { ...dto, status: INITIAL_STATUS },
        tx,
      );
    } catch (error) {
      if (error instanceof DuplicateDocumentNumberError) {
        throw new DuplicateDocumentNumberException();
      }
      throw error;
    }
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

function assertStatusTransition(
  from: BeneficiaryStatus,
  to: BeneficiaryStatus,
): void {
  if (!isAllowedStatusTransition(from, to)) {
    throw new ConflictException(
      `A beneficiary cannot change from ${from} to ${to}.`,
    );
  }
}

/** The fields the update touched, as they are in `beneficiary`. */
function pickChangedFields(
  beneficiary: Beneficiary,
  dto: UpdateBeneficiaryDto,
): Partial<Beneficiary> {
  const fields = Object.keys(dto).filter(
    (key): key is keyof UpdateBeneficiaryDto => key in beneficiary,
  );
  return Object.fromEntries(fields.map((key) => [key, beneficiary[key]]));
}
