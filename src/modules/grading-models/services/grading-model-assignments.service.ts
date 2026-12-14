import { ConflictException, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import {
  GradingModelVersionStatus,
  PeriodStatus,
} from '../../../common/enums/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import { EventPublisher } from '../../../common/ports/event-publisher.js';
import {
  TransactionRunner,
  type Transaction,
} from '../../../common/ports/transaction-runner.js';
import type { AcademicPeriod } from '../../academic-periods/academic-periods.types.js';
import { AcademicPeriodsService } from '../../academic-periods/services/academic-periods.service.js';
import { ScopeService } from '../../auth/index.js';
import type { Ies } from '../../ies/ies.types.js';
import { IesService } from '../../ies/ies.service.js';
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

/**
 * `delegatesGradingModel` is a column of `ies` that the IES entity does not
 * expose yet (HU-01 keeps it in memory); until it does, nothing is delegated.
 */
function delegatesGradingModel(ies: Ies): boolean {
  return 'delegatesGradingModel' in ies && ies.delegatesGradingModel === true;
}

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
      delegatesGradingModel: delegatesGradingModel(ies),
    });

    const created = await this.transactions.run((tx) =>
      this.register(iesId, dto, user, tx),
    );
    await this.announce(created, user);
    return created.assignment;
  }

  /** Assignments of an IES, newest first; 404 outside the user's scope. */
  async findByIes(
    iesId: string,
    user: AuthUser,
  ): Promise<GradingModelAssignment[]> {
    await this.ies.findOne(iesId, user);
    return this.assignmentDao.findByIes(iesId);
  }

  private async register(
    iesId: string,
    dto: CreateAssignmentDto,
    user: AuthUser,
    tx: Transaction,
  ): Promise<CreatedAssignment> {
    const view = await this.gradingModels.findVersion(dto.versionId, tx);
    assertIsPublished(view);
    const period = await this.periods.findOne(dto.fromPeriodId, tx);
    assertNotClosed(period);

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
    await this.audit.record(
      {
        userId: user.id,
        action: 'CREATE',
        entity: GRADING_MODEL_ASSIGNMENT_AUDIT_ENTITY,
        entityId: assignment.id,
        iesId,
        newValue: assignment,
        reason: dto.reason,
      },
      tx,
    );
    return { ...view, assignment };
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

/** Closed periods are never graded again with another version. */
function assertNotClosed(period: AcademicPeriod): void {
  if (period.status === PeriodStatus.CLOSED) {
    throw new ConflictException(
      `Period "${period.code}" is CLOSED: a grading model cannot start in it.`,
    );
  }
}
