import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../common/decorators/index.js';
import type { Page } from '../../common/dto/page.js';
import { BeneficiaryStatus, Role } from '../../common/enums/index.js';
import { AuditLogger } from '../../common/ports/audit-logger.js';
import { TenantTransactionRunner } from '../../common/ports/tenant-transaction-runner.js';
import { AccountInvitation } from '../users/account-invitation.js';
import type { Transaction } from '../../common/ports/transaction-runner.js';
import { toPage } from '../../common/utils/to-page.js';
import { IesSchemaNotFoundError } from '../../database/tenant-prisma.service.js';
import { ScopeService } from '../auth/index.js';
import type {
  Beneficiary,
  BeneficiaryStatusChange,
} from './beneficiaries.types.js';
import {
  BeneficiaryNotFoundError,
  BeneficiaryDao,
  DuplicateDocumentNumberError,
  StaleBeneficiaryStatusError,
  type BeneficiaryFilter,
} from './dao/beneficiary.dao.js';
import type { BeneficiaryQueryDto } from './dto/beneficiary-query.dto.js';
import type { CreateBeneficiaryDto } from './dto/create-beneficiary.dto.js';
import type { UpdateBeneficiaryStatusDto } from './dto/update-beneficiary-status.dto.js';
import type { UpdateBeneficiaryDto } from './dto/update-beneficiary.dto.js';
import {
  DuplicateDocumentNumberException,
  EmailInUseException,
  IesNotReadyException,
  InactiveProgramException,
  SemesterOutOfRangeException,
} from './beneficiary.errors.js';
import { IesDirectory } from './ies-directory.js';
import { ProgramDirectory } from './program-directory.js';
import { isAllowedStatusTransition } from './rules/status-transitions.js';
import {
  StudentAccountDao,
  StudentEmailUniqueViolationError,
} from './dao/student-account.dao.js';

const AUDIT_ENTITY = 'beneficiary';

/** Initial status of every new beneficiary (functional design, section 5.1). */
const INITIAL_STATUS = BeneficiaryStatus.ACTIVE;

/**
 * Registration and management of beneficiaries (HU-06). Every operation is
 * limited to the IES the user may reach: outside it the answer is 404. Public
 * checks run outside the tenant transaction; writes run inside it.
 */
@Injectable()
export class BeneficiariesService {
  constructor(
    private readonly beneficiaryDao: BeneficiaryDao,
    private readonly transactions: TenantTransactionRunner,
    private readonly audit: AuditLogger,
    private readonly scope: ScopeService,
    private readonly iesDirectory: IesDirectory,
    private readonly programs: ProgramDirectory,
    private readonly studentAccounts: StudentAccountDao,
    private readonly invitation: AccountInvitation,
  ) {}

  /** Registers an ACTIVE beneficiary in an IES within the user's scope. */
  async create(
    dto: CreateBeneficiaryDto,
    user: AuthUser,
  ): Promise<Beneficiary> {
    await this.validateRegistration(dto, user);

    const result = await this.runInIes(dto.iesId, async (tx) => {
      const created = await this.insert(dto, user.id, tx);
      const account = await this.createStudentAccount(created, tx);
      await this.audit.record(
        {
          userId: user.id,
          action: 'CREATE',
          entity: AUDIT_ENTITY,
          entityId: created.id,
          studentId: created.id,
          iesId: created.iesId,
          newValue: auditedRegistration(created),
        },
        tx,
      );
      return { beneficiary: created, account };
    });
    // Not awaited: it never throws, and a slow mail server must not delay the
    // registration nor multiply its delay by each row of a bulk import.
    void this.invitation.send(result.account);
    return result.beneficiary;
  }

  /** Checks registration rules without creating a beneficiary or account. */
  async validateRegistration(
    dto: CreateBeneficiaryDto,
    user: AuthUser,
  ): Promise<void> {
    await this.scope.assertIesAccess(user, dto.iesId);
    await this.assertEnrollmentTarget(dto);
    await this.assertDocumentNumberIsAvailable(dto.documentNumber);
    await this.assertEmailIsAvailable(dto.email);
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

  /** Enrollment corrections are restricted to the Secretariat and preserve existing sheets. */
  async update(
    id: string,
    dto: UpdateBeneficiaryDto,
    user: AuthUser,
  ): Promise<Beneficiary> {
    const current = await this.getAccessible(id, user);
    const { reason, ...changes } = dto;
    const correctingEnrollment =
      changes.currentSemester !== undefined || changes.programId !== undefined;
    const target = {
      iesId: current.iesId,
      programId: changes.programId ?? current.programId,
      currentSemester: changes.currentSemester ?? current.currentSemester,
    };
    if (correctingEnrollment) {
      if (user.role !== Role.ADMIN)
        throw new ForbiddenException(
          'Only administrators can correct enrollment.',
        );
      await this.assertEnrollmentTarget(target);
    }
    if (dto.email && !isSameEmail(dto.email, current.email)) {
      await this.assertEmailIsAvailable(dto.email);
    }
    return this.runInIes(current.iesId, async (tx) => {
      const stored = await this.getAccessible(id, user, tx);
      const updated = await this.saveUpdate(id, changes, tx);
      // Roll back if a concurrent edit changed the other half of the validated pair.
      if (
        correctingEnrollment &&
        (updated.programId !== target.programId ||
          updated.currentSemester !== target.currentSemester)
      ) {
        throw new ConflictException('Enrollment changed. Reload and retry.');
      }
      await this.syncStudentAccount(id, dto, tx);

      await this.audit.record(
        {
          userId: user.id,
          action: 'UPDATE',
          entity: AUDIT_ENTITY,
          entityId: id,
          studentId: id,
          iesId: current.iesId,
          oldValue: pickChangedFields(stored, changes),
          newValue: pickChangedFields(updated, changes),
          reason,
        },
        tx,
      );
      return updated;
    });
  }

  /** Applies a status transition of section 5.1 and keeps its history. */
  async updateStatus(
    id: string,
    { status, reason, effectiveDate }: UpdateBeneficiaryStatusDto,
    user: AuthUser,
  ): Promise<Beneficiary> {
    const current = await this.getAccessible(id, user);
    assertStatusTransition(current.status, status, user.role);

    return this.runInIes(current.iesId, async (tx) => {
      const stored = await this.getAccessible(id, user, tx);
      assertStatusTransition(stored.status, status, user.role);

      const updated = await this.saveStatus(
        id,
        {
          previousStatus: stored.status,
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
          studentId: id,
          iesId: current.iesId,
          oldValue: { status: stored.status },
          newValue: { status, effectiveDate },
          reason,
        },
        tx,
      );
      return updated;
    });
  }

  /** Intersects the client filters with the scope of the shared policy. */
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

  /** An IES without a tenant schema cannot register beneficiaries yet. */
  private async runInIes<T>(
    iesId: string,
    work: (tx: Transaction) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.transactions.run(iesId, work);
    } catch (error) {
      if (
        error instanceof IesSchemaNotFoundError &&
        error.problem === 'has no schema yet'
      ) {
        throw new IesNotReadyException(iesId);
      }
      throw error;
    }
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

  /** Maps a missing tenant row to the same 404 as the initial scope lookup. */
  private async saveUpdate(
    id: string,
    changes: UpdateBeneficiaryDto,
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

  /** The IES must exist and the program must be active in it. */
  private async assertEnrollmentTarget(dto: {
    iesId: string;
    programId: string;
    currentSemester: number;
  }): Promise<void> {
    const { iesId, programId, currentSemester } = dto;
    if (!(await this.iesDirectory.exists(iesId))) {
      throw new NotFoundException(`IES "${iesId}" does not exist.`);
    }

    const program = await this.programs.findById(programId);
    if (!program || program.iesId !== iesId) {
      throw new NotFoundException(
        `Program "${programId}" does not exist in IES "${iesId}".`,
      );
    }
    if (!program.active) throw new InactiveProgramException(programId);
    if (currentSemester > program.durationSemesters) {
      throw new SemesterOutOfRangeException(
        currentSemester,
        program.durationSemesters,
      );
    }
  }

  private async assertDocumentNumberIsAvailable(
    documentNumber: string,
  ): Promise<void> {
    if (await this.beneficiaryDao.isDocumentNumberRegistered(documentNumber)) {
      throw new DuplicateDocumentNumberException();
    }
  }

  private async assertEmailIsAvailable(email: string): Promise<void> {
    if (await this.studentAccounts.isEmailInUse(email))
      throw new EmailInUseException();
  }

  /** Keeps the name and the sign-in email of the account equal to the record. */
  private async syncStudentAccount(
    beneficiaryId: string,
    { email, fullName }: UpdateBeneficiaryDto,
    tx: Transaction,
  ): Promise<void> {
    if (email === undefined && fullName === undefined) return;
    try {
      await this.studentAccounts.update(
        { beneficiaryId, email, name: fullName },
        tx,
      );
    } catch (error) {
      throw toEmailConflict(error);
    }
  }

  private async createStudentAccount(
    beneficiary: Beneficiary,
    tx: Transaction,
  ) {
    try {
      return await this.studentAccounts.create(
        {
          beneficiaryId: beneficiary.id,
          email: beneficiary.email,
          name: beneficiary.fullName,
          iesId: beneficiary.iesId,
        },
        tx,
      );
    } catch (error) {
      throw toEmailConflict(error);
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
  role: Role,
): void {
  const reversal =
    from === BeneficiaryStatus.BENEFIT_LOST &&
    to === BeneficiaryStatus.SUSPENDED;
  if (
    (role === Role.SUPERVISOR && !reversal) ||
    (reversal && role !== Role.ADMIN && role !== Role.SUPERVISOR)
  )
    throw new ForbiddenException(
      'This role cannot perform the requested status change.',
    );
  if (!isAllowedStatusTransition(from, to)) {
    throw new ConflictException(
      `A beneficiary cannot change from ${from} to ${to}.`,
    );
  }
}

/** The fields the update touched, as they are in `beneficiary`. */
function pickChangedFields(
  beneficiary: Beneficiary,
  dto: Omit<UpdateBeneficiaryDto, 'reason'>,
): Partial<Beneficiary> {
  const fields = Object.keys(dto).filter(
    (key): key is keyof typeof dto => key in beneficiary,
  );
  return Object.fromEntries(fields.map((key) => [key, beneficiary[key]]));
}

function isSameEmail(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

/** Another request may take the email between the check and the write. */
function toEmailConflict(error: unknown): unknown {
  return error instanceof StudentEmailUniqueViolationError
    ? new EmailInUseException()
    : error;
}
