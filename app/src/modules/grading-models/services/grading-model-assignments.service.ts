import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import type { Page } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import { toPage } from '../../../common/utils/to-page.js';
import { GradingModelVersionStatus } from '../../../common/enums/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import { EventPublisher } from '../../../common/ports/event-publisher.js';
import {
  TransactionRunner,
  type Transaction,
} from '../../../common/ports/transaction-runner.js';
import type { AcademicPeriod } from '../../academic-periods/academic-periods.types.js';
import { AcademicPeriodsService } from '../../academic-periods/services/academic-periods.service.js';
import { ScopeService } from '../../auth/index.js';
import { ProgramsService } from '../../programs/programs.service.js';
import { IesService } from '../../ies/ies.service.js';
import { ClosedPeriodDao } from '../dao/closed-period.dao.js';
import { GradingModelAssignmentDao } from '../dao/grading-model-assignment.dao.js';
import type { CreateAssignmentDto } from '../dto/create-assignment.dto.js';
import {
  GRADING_MODEL_ASSIGNED_EVENT,
  GRADING_MODEL_ASSIGNMENT_AUDIT_ENTITY,
  type GradingModelAssignedEvent,
  type GradingModelAssignment,
  type GradingModelVersionView,
} from '../grading-models.types.js';
import { GradingModelsService } from './grading-models.service.js';

interface CreatedAssignment extends GradingModelVersionView {
  assignment: GradingModelAssignment;
}

/** Puts PUBLISHED versions in force for an IES or one of its programs. */
@Injectable()
export class GradingModelAssignmentsService {
  constructor(
    private readonly assignmentDao: GradingModelAssignmentDao,
    private readonly gradingModels: GradingModelsService,
    private readonly ies: IesService,
    private readonly periods: AcademicPeriodsService,
    private readonly programs: ProgramsService,
    private readonly closedPeriods: ClosedPeriodDao,
    private readonly scope: ScopeService,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogger,
    private readonly events: EventPublisher,
  ) {}

  /**
   * Registers the version in force from a period on and closes the previous
   * assignment of the same IES and program. The first one activates the IES.
   */
  async assign(
    iesId: string,
    dto: CreateAssignmentDto,
    user: AuthUser,
  ): Promise<GradingModelAssignment> {
    const ies = await this.ies.findOne(iesId, user);
    await this.scope.assertCanConfigureGradingModel(user, {
      id: ies.id,
      delegatesGradingModel: ies.delegatesGradingModel ?? false,
    });

    const created = await this.transactions.run((tx) =>
      this.register(iesId, dto, user, tx),
    );
    await this.announce(created, user);
    return created.assignment;
  }

  /** One page of the assignments of an IES, newest first; 404 outside the user's scope. */
  async findByIes(
    iesId: string,
    pagination: PaginationQueryDto,
    user: AuthUser,
  ): Promise<Page<GradingModelAssignment>> {
    await this.ies.findOne(iesId, user);
    const { data, total } = await this.assignmentDao.findByIes(
      iesId,
      pagination,
    );
    return toPage(data, total, pagination);
  }

  /** One assignment of an IES; 404 if it belongs to another IES or is outside the scope. */
  async findOne(
    iesId: string,
    id: string,
    user: AuthUser,
  ): Promise<GradingModelAssignment> {
    await this.ies.findOne(iesId, user);
    const assignment = await this.assignmentDao.findById(id);
    if (assignment?.iesId !== iesId) {
      throw new NotFoundException(
        `Grading model assignment "${id}" does not exist in IES "${iesId}".`,
      );
    }
    return assignment;
  }

  private async register(
    iesId: string,
    dto: CreateAssignmentDto,
    user: AuthUser,
    tx: Transaction,
  ): Promise<CreatedAssignment> {
    await this.assertProgramOfIes(iesId, dto.programId, tx);
    const view = await this.gradingModels.findVersion(dto.versionId, tx);
    assertIsPublished(view);
    const period = await this.periods.findOne(dto.fromPeriodId, tx);
    await this.assertCoversNoClosedPeriod(iesId, period, tx);

    const target = { iesId, programId: dto.programId };
    const previous = await this.assignmentDao.findByTarget(target, tx);
    await this.assertStartsAfter(previous, period, tx);
    await this.closeCurrent(previous, period, user, tx);

    const assignment = await this.assignmentDao.create(
      {
        ...target,
        versionId: view.version.id,
        fromPeriodId: period.id,
        toPeriodId: null,
        reason: dto.reason,
        registeredById: user.id,
      },
      tx,
    );
    const records = await this.assignmentDao.realignOpenRecords(
      assignment,
      period.startDate,
      tx,
    );
    if (
      records.some((row) => row.graded) &&
      (!dto.gradedRecords || !dto.reason)
    ) {
      throw new ConflictException(
        'Graded records require an explicit KEEP or REQUEST_REVIEW decision and reason.',
      );
    }
    await this.audit.record(
      {
        userId: user.id,
        action: 'CREATE',
        entity: GRADING_MODEL_ASSIGNMENT_AUDIT_ENTITY,
        entityId: assignment.id,
        iesId,
        newValue: records.length
          ? { ...assignment, records, gradedRecords: dto.gradedRecords ?? null }
          : assignment,
        reason: dto.reason,
      },
      tx,
    );
    return { ...view, assignment };
  }

  /** A program-level assignment only targets a program of the same IES. */
  private async assertProgramOfIes(
    iesId: string,
    programId: string | null,
    tx: Transaction,
  ): Promise<void> {
    if (programId === null) return;
    const program = await this.programs.findReference(programId, tx);
    if (program?.iesId !== iesId) {
      throw new NotFoundException(
        `Program "${programId}" does not exist in IES "${iesId}".`,
      );
    }
  }

  /**
   * Section 4.6: a closed period is never graded with another version. The
   * new assignment covers its first period and every later one, so none of
   * them may be closed, for every IES or only for this one.
   */
  private async assertCoversNoClosedPeriod(
    iesId: string,
    from: AcademicPeriod,
    tx: Transaction,
  ): Promise<void> {
    const [closed] = await this.closedPeriods.findStartingFrom(
      { iesId, from: from.startDate },
      tx,
    );
    if (!closed) return;
    throw new ConflictException(
      `Period "${closed.code}" is closed for this IES: a grading model starting in "${from.code}" would change its grades. Reopen it first.`,
    );
  }

  /** A new assignment starts after every earlier one of the same IES and program. */
  private async assertStartsAfter(
    previous: GradingModelAssignment[],
    period: AcademicPeriod,
    tx: Transaction,
  ): Promise<void> {
    for (const assignment of previous) {
      const from = await this.periods.findOne(assignment.fromPeriodId, tx);
      if (from.startDate >= period.startDate) {
        throw new ConflictException(
          `The IES already has a grading model from period "${from.code}": a new one must start after it.`,
        );
      }
    }
  }

  /** The assignment in force until now ends where the new one starts. */
  private async closeCurrent(
    previous: GradingModelAssignment[],
    period: AcademicPeriod,
    user: AuthUser,
    tx: Transaction,
  ): Promise<void> {
    const current = previous.find(({ toPeriodId }) => toPeriodId === null);
    if (!current) return;

    const ended = await this.assignmentDao.setEndPeriod(
      current.id,
      period.id,
      tx,
    );
    await this.audit.record(
      {
        userId: user.id,
        action: 'UPDATE',
        entity: GRADING_MODEL_ASSIGNMENT_AUDIT_ENTITY,
        entityId: current.id,
        iesId: current.iesId,
        oldValue: current,
        newValue: ended,
      },
      tx,
    );
  }

  /** Runs once the transaction is over, as the other modules do. */
  private async announce(
    { assignment, model, version }: CreatedAssignment,
    user: AuthUser,
  ): Promise<void> {
    // No event bus is wired yet (EventPublisher is a no-op), so the IES is
    // told directly. handleGradingModelPublished is idempotent.
    await this.ies.handleGradingModelPublished({
      iesId: assignment.iesId,
      gradingModelId: model.id,
      version: version.version,
      userId: user.id,
    });
    const event: GradingModelAssignedEvent = {
      assignmentId: assignment.id,
      iesId: assignment.iesId,
      programId: assignment.programId,
      versionId: assignment.versionId,
      fromPeriodId: assignment.fromPeriodId,
      userId: user.id,
    };
    await this.events.publish(GRADING_MODEL_ASSIGNED_EVENT, event);
  }
}

function assertIsPublished({ version }: GradingModelVersionView): void {
  if (version.status !== GradingModelVersionStatus.PUBLISHED) {
    throw new ConflictException(
      `Version ${version.version} is ${version.status}: only a PUBLISHED version can be put in force.`,
    );
  }
}
