import { AuthContextCache } from '../../common/ports/auth-context-cache.js';
import { NoAuthContextCache } from '../../common/utils/pass-through-caches.js';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { AuthUser } from '../../common/decorators/index.js';
import type { Page } from '../../common/dto/page.js';
import {
  BeneficiaryStatus,
  BeneficiaryStatusCause,
  Role,
} from '../../common/enums/index.js';
import { AuditLogger } from '../../common/ports/audit-logger.js';
import { EventPublisher } from '../../common/ports/event-publisher.js';
import { TenantTransactionRunner } from '../../common/ports/tenant-transaction-runner.js';
import { AccountInvitation } from '../users/account-invitation.js';
import type { Transaction } from '../../common/ports/transaction-runner.js';
import { describeError } from '../../common/utils/error-details.js';
import { toPage } from '../../common/utils/to-page.js';
import { IesSchemaNotFoundError } from '../../database/tenant-prisma.service.js';
import { ScopeService } from '../auth/index.js';
import {
  BENEFICIARY_REGISTERED_EVENT,
  BENEFICIARY_STATUS_CHANGED_EVENT,
  type Beneficiary,
  type BeneficiaryRegisteredEvent,
  type BeneficiaryStatusChange,
  type BeneficiaryStatusChangedEvent,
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
import {
  ProgramDirectory,
  type ProgramReference,
} from './program-directory.js';
import {
  isAllowedStatusTransition,
  isBenefitLossReversal,
  type StatusState,
} from './rules/status-transitions.js';
import {
  StudentAccountDao,
  StudentEmailUniqueViolationError,
  type StudentAccount,
  type StudentAccountUpdate,
} from './dao/student-account.dao.js';
import { TaskQueue } from './task-queue.js';

const AUDIT_ENTITY = 'beneficiary';
const INVITATIONS_AT_ONCE = 2;

/** Initial status of every new beneficiary (functional design, section 5.1). */
const INITIAL_STATUS = BeneficiaryStatus.ACTIVE;

/** Where the promotion takes a student who completed the final semester. */
const GRADUATION: StatusState = {
  status: BeneficiaryStatus.GRADUATED,
  cause: BeneficiaryStatusCause.GRADUATION,
};

/** The Secretariat roles that may reverse a benefit loss (UC-046). */
const LOSS_REVERSAL_ROLES: readonly Role[] = [Role.ADMIN, Role.SUPERVISOR];

/**
 * Registration and management of beneficiaries (HU-06). Every operation is
 * limited to the IES the user may reach: outside it the answer is 404. Public
 * checks run outside the tenant transaction; writes run inside it.
 */
@Injectable()
export class BeneficiariesService {
  private readonly logger = new Logger(BeneficiariesService.name);
  /**
   * Invitations hold a database connection while they send: two at a time,
   * so a bulk import cannot take the pool from the registrations.
   */
  private readonly invitations = new TaskQueue(INVITATIONS_AT_ONCE);

  constructor(
    private readonly beneficiaryDao: BeneficiaryDao,
    private readonly transactions: TenantTransactionRunner,
    private readonly audit: AuditLogger,
    private readonly scope: ScopeService,
    private readonly iesDirectory: IesDirectory,
    private readonly programs: ProgramDirectory,
    private readonly studentAccounts: StudentAccountDao,
    private readonly invitation: AccountInvitation,
    @Optional()
    private readonly sessions: AuthContextCache = new NoAuthContextCache(),
    @Optional() private readonly events?: EventPublisher,
  ) {}

  /** Registers an ACTIVE beneficiary in an IES within the user's scope. */
  async create(
    dto: CreateBeneficiaryDto,
    user: AuthUser,
  ): Promise<Beneficiary> {
    await this.validateRegistration(dto, user);

    const result = await this.runInIes(dto.iesId, async (tx) => {
      // Checked again under a shared lock: a program deactivated since the
      // check above stops the registration instead of receiving it.
      assertProgramAccepts(
        dto,
        await this.beneficiaryDao.findProgramForShare(dto.programId, tx),
      );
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
    // Not awaited: a slow mail server must not delay the registration nor
    // multiply its delay by each row of a bulk import.
    void this.inviteAtCurrentEmail(result.account);
    await this.publishRegistered(result.beneficiary, user.id);
    return result.beneficiary;
  }

  /** Checks registration rules without creating a beneficiary or account. */
  async validateRegistration(
    dto: CreateBeneficiaryDto,
    user: AuthUser,
  ): Promise<void> {
    await this.scope.assertIesAccess(user, dto.iesId);
    await this.assertEnrollmentTarget(dto);
    await this.assertIesIsReady(dto.iesId);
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
    const result = await this.runInIes(current.iesId, async (tx) => {
      // Locked until commit: a concurrent edit waits, so the old values
      // audited here are exactly the ones this update replaces.
      const stored = await this.getAccessibleForUpdate(id, user, tx);
      if (correctingEnrollment) {
        assertProgramAccepts(
          target,
          await this.beneficiaryDao.findProgramForShare(target.programId, tx),
        );
      }
      const updated = await this.saveUpdate(id, changes, tx);
      // Roll back if a concurrent edit changed the other half of the validated pair.
      if (
        correctingEnrollment &&
        (updated.programId !== target.programId ||
          updated.currentSemester !== target.currentSemester)
      ) {
        throw new ConflictException('Enrollment changed. Reload and retry.');
      }
      const account = await this.syncStudentAccount(id, dto, tx);
      // A link or session obtained through the old email must not survive
      // the change; it is undone with the edit if anything below fails.
      if (account?.emailChanged) {
        await this.sessions.changing(account.id);
        await this.studentAccounts.revokeCredentials(account.id, tx);
      }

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
      return { beneficiary: updated, account };
    });
    // After the commit, like the registration: a student who has not chosen
    // a password yet gets a fresh invitation at the address now in force.
    const { account } = result;
    if (account?.emailChanged && !account.hasPassword) {
      void this.inviteAtCurrentEmail(account);
    }
    return result.beneficiary;
  }

  /** Applies a status transition of section 5.1 and keeps its history. */
  async updateStatus(
    id: string,
    { status, cause, reason, effectiveDate }: UpdateBeneficiaryStatusDto,
    user: AuthUser,
  ): Promise<Beneficiary> {
    const target: StatusState = { status, cause: cause ?? null };
    const current = await this.getAccessible(id, user);
    assertStatusTransition(statusStateOf(current), target, user.role);

    const changed = await this.runInIes(current.iesId, async (tx) => {
      const stored = await this.getAccessible(id, user, tx);
      const from = statusStateOf(stored);
      assertStatusTransition(from, target, user.role);

      const updated = await this.saveStatus(
        id,
        {
          previousStatus: from.status,
          previousCause: from.cause,
          newStatus: target.status,
          newCause: target.cause,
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
          oldValue: { status: from.status, cause: from.cause },
          newValue: { status, cause: target.cause, effectiveDate },
          reason,
        },
        tx,
      );
      return { updated, previousStatus: from.status };
    });
    await this.publishStatusChanged(
      changed.updated,
      changed.previousStatus,
      effectiveDate,
      user.id,
    );
    return changed.updated;
  }

  /** Advances `currentSemester` inside an existing tenant transaction on promotion. */
  async advanceSemesterForPromotion(
    params: {
      beneficiaryId: string;
      newSemester: number;
      reason: string | null;
      userId: string;
    },
    tx: Transaction,
  ): Promise<Beneficiary> {
    const stored = await this.beneficiaryDao.findById(params.beneficiaryId, tx);
    if (!stored) {
      throw new NotFoundException(
        `Beneficiary "${params.beneficiaryId}" does not exist.`,
      );
    }
    const updated = await this.beneficiaryDao.updateSemester(
      params.beneficiaryId,
      params.newSemester,
      tx,
    );
    await this.audit.record(
      {
        userId: params.userId,
        action: 'UPDATE',
        entity: AUDIT_ENTITY,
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
  async graduateForPromotion(
    params: {
      role: Role;
      beneficiaryId: string;
      reason: string;
      effectiveDate: string;
      userId: string;
    },
    tx: Transaction,
  ): Promise<Beneficiary> {
    const stored = await this.beneficiaryDao.findById(params.beneficiaryId, tx);
    if (!stored) {
      throw new NotFoundException(
        `Beneficiary "${params.beneficiaryId}" does not exist.`,
      );
    }
    const from = statusStateOf(stored);
    assertStatusTransition(from, GRADUATION, params.role, {
      viaPromotion: true,
    });

    const updated = await this.saveStatus(
      params.beneficiaryId,
      {
        previousStatus: from.status,
        previousCause: from.cause,
        newStatus: GRADUATION.status,
        newCause: GRADUATION.cause,
        reason: params.reason,
        effectiveDate: params.effectiveDate,
        changedById: params.userId,
      },
      tx,
    );
    await this.audit.record(
      {
        userId: params.userId,
        action: 'STATUS_CHANGE',
        entity: AUDIT_ENTITY,
        entityId: updated.id,
        studentId: updated.id,
        iesId: updated.iesId,
        oldValue: { status: from.status, cause: from.cause },
        newValue: {
          status: GRADUATION.status,
          cause: GRADUATION.cause,
          effectiveDate: params.effectiveDate,
        },
        reason: params.reason,
      },
      tx,
    );
    return updated;
  }

  /** Announces the registration after the commit. */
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
      this.logger.error(`Publishing ${name} failed: ${describeError(error)}`);
    }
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
    return this.assertAccessible(id, beneficiary, user);
  }

  /** Like {@link getAccessible}, but locks the row until `tx` ends. */
  private async getAccessibleForUpdate(
    id: string,
    user: AuthUser,
    tx: Transaction,
  ): Promise<Beneficiary> {
    const beneficiary = await this.beneficiaryDao.findByIdForUpdate(id, tx);
    return this.assertAccessible(id, beneficiary, user);
  }

  private async assertAccessible(
    id: string,
    beneficiary: Beneficiary | null,
    user: AuthUser,
  ): Promise<Beneficiary> {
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

    assertProgramAccepts(
      { iesId, programId, currentSemester },
      await this.programs.findById(programId),
    );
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

  private async assertEmailIsAvailable(email: string): Promise<void> {
    if (await this.studentAccounts.isEmailInUse(email))
      throw new EmailInUseException();
  }

  /**
   * Sends the invitation only while `account.email` is still the address of
   * the account, holding the account lock: an email change made before skips
   * this invitation (that change sends its own), and one made during waits
   * and then revokes the link created here. The old address never keeps a
   * working link. Never throws.
   */
  private async inviteAtCurrentEmail(account: StudentAccount): Promise<void> {
    try {
      await this.invitations.run(() =>
        this.studentAccounts.withLockedAccount(account.id, async (current) => {
          if (!current || current.hasPassword) return;
          if (!isSameEmail(current.email, account.email)) return;
          await this.invitation.send(current);
        }),
      );
    } catch (error) {
      // Like the invitation itself: the student can still ask for a link.
      this.logger.error(`Account invitation failed: ${describeError(error)}`);
    }
  }

  /** Keeps the name and the sign-in email of the account equal to the record. */
  private async syncStudentAccount(
    beneficiaryId: string,
    { email, fullName }: UpdateBeneficiaryDto,
    tx: Transaction,
  ): Promise<StudentAccountUpdate | null> {
    if (email === undefined && fullName === undefined) return null;
    try {
      return await this.studentAccounts.update(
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

function statusStateOf(beneficiary: Beneficiary): StatusState {
  return { status: beneficiary.status, cause: beneficiary.statusCause };
}

function describeStatus({ status, cause }: StatusState): string {
  return cause ? `${status} (${cause})` : status;
}

function assertStatusTransition(
  from: StatusState,
  to: StatusState,
  role: Role,
  { viaPromotion = false }: { viaPromotion?: boolean } = {},
): void {
  if (!mayRequestStatusChange(from, to, role, viaPromotion))
    throw new ForbiddenException(
      'This role cannot perform the requested status change.',
    );
  if (!isAllowedStatusTransition(from, to)) {
    throw new ConflictException(
      `A beneficiary cannot change from ${describeStatus(from)} to ${describeStatus(to)}.`,
    );
  }
}

/**
 * Supervisors only reverse a benefit loss, and only the Secretariat (ADMIN
 * or SUPERVISOR) may reverse it. A benefit loss and a graduation outside the
 * promotion are Secretariat decisions too: an IES operator cannot make them
 * (F-BEN-011).
 */
function mayRequestStatusChange(
  from: StatusState,
  to: StatusState,
  role: Role,
  viaPromotion: boolean,
): boolean {
  if (isBenefitLossReversal(from, to))
    return LOSS_REVERSAL_ROLES.includes(role);
  if (role === Role.SUPERVISOR) return false;
  if (role === Role.ADMIN || viaPromotion) return true;
  return (
    to.cause !== BeneficiaryStatusCause.BENEFIT_LOSS &&
    to.status !== BeneficiaryStatus.GRADUATED
  );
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

/** The program must exist in the IES, be active and have the semester. */
function assertProgramAccepts(
  {
    iesId,
    programId,
    currentSemester,
  }: { iesId: string; programId: string; currentSemester: number },
  program: ProgramReference | null,
): void {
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
