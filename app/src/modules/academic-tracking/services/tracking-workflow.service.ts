import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import { TrackingRecordStatus } from '../../../common/enums/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { AuditAction } from '../../../generated/prisma/enums.js';
import type {
  GradingModel,
  GradingModelVersion,
} from '../../grading-models/grading-models.types.js';
import {
  TRACKING_RECORD_AUDIT_ENTITY,
  type TrackingRecord,
  type TrackingRecordDetail,
} from '../academic-tracking.types.js';
import {
  TrackingRecordDao,
  type TrackingRecordBundle,
} from '../dao/tracking-record.dao.js';
import type { ReturnTrackingRecordDto } from '../dto/return-tracking-record.dto.js';
import {
  assertReadyForClosure,
  assertEnglishRecordCompletedForClosure,
  assertObservationsForRiskOrFailure,
  assertTrackingStatusTransition,
} from '../rules/tracking-validation.rules.js';
import { buildTrackingDetail } from '../rules/tracking-detail.js';
import { TrackingContextService } from './tracking-context.service.js';
import { TrackingEvents } from './tracking-events.service.js';
import { TrackingModelsService } from './tracking-models.service.js';
import { TrackingRiskService } from './tracking-risk.service.js';

interface StatusTransitionCommand {
  current: TrackingRecordBundle;
  targetStatus: TrackingRecordStatus;
  validateCompleteness: boolean;
  closedAt: Date | null | undefined;
  returnComment: string | undefined;
  reason: string | null;
  userId: string;
}

/** Handles tracking record closure requests, approval and correction returns. */
@Injectable()
export class TrackingWorkflowService {
  constructor(
    private readonly trackingDao: TrackingRecordDao,
    private readonly context: TrackingContextService,
    private readonly models: TrackingModelsService,
    private readonly audit: AuditLogger,
    private readonly risk: TrackingRiskService,
    private readonly events: TrackingEvents,
  ) {}

  /** Submits a tracking record for Secretariat closure review (`CLOSURE_REQUESTED`). */
  async requestClosure(
    recordId: string,
    user: AuthUser,
  ): Promise<TrackingRecordDetail> {
    const current = await this.context.getAccessibleBundle(recordId, user);
    await this.context.assertWritableForIes(
      current.record.periodId,
      current.record.iesId,
    );
    return this.transitionStatus({
      current,
      targetStatus: TrackingRecordStatus.CLOSURE_REQUESTED,
      validateCompleteness: true,
      closedAt: undefined,
      returnComment: undefined,
      reason: null,
      userId: user.id,
    });
  }

  /** Approves and locks a tracking record (`CLOSURE_REQUESTED` -> `CLOSED`). */
  async close(recordId: string, user: AuthUser): Promise<TrackingRecordDetail> {
    const current = await this.context.getAccessibleBundle(recordId, user);
    await this.context.assertPeriodNotGloballyClosed(current.record.periodId);
    return this.transitionStatus({
      current,
      targetStatus: TrackingRecordStatus.CLOSED,
      validateCompleteness: true,
      closedAt: new Date(),
      returnComment: undefined,
      reason: null,
      userId: user.id,
    });
  }

  /** Returns a tracking record to the IES operator for correction with a reason. */
  async returnForCorrection(
    recordId: string,
    dto: ReturnTrackingRecordDto,
    user: AuthUser,
  ): Promise<TrackingRecordDetail> {
    const current = await this.context.getAccessibleBundle(recordId, user);
    await this.context.assertPeriodNotGloballyClosed(current.record.periodId);
    return this.transitionStatus({
      current,
      targetStatus: TrackingRecordStatus.CORRECTION_PENDING,
      validateCompleteness: false,
      closedAt: null,
      returnComment: dto.reason,
      reason: dto.reason,
      userId: user.id,
    });
  }

  private async transitionStatus(
    cmd: StatusTransitionCommand,
  ): Promise<TrackingRecordDetail> {
    const { model, version } = await this.models.findVersion(
      cmd.current.record.versionId,
    );

    const updated = await this.context.runInIes(
      cmd.current.record.iesId,
      (tx) => this.applyTransition(cmd, model, version, tx),
    );
    await this.events.statusChanged(updated.record, {
      previousStatus: cmd.current.record.status,
      reason: cmd.reason,
      userId: cmd.userId,
    });
    return updated;
  }

  private async applyTransition(
    cmd: StatusTransitionCommand,
    model: GradingModel,
    version: GradingModelVersion,
    tx: Transaction,
  ): Promise<TrackingRecordDetail> {
    const bundle = await this.context.lockBundle(
      cmd.current.record.iesId,
      cmd.current.record.id,
      tx,
    );
    assertTrackingStatusTransition({
      from: bundle.record.status,
      to: cmd.targetStatus,
      reason: cmd.reason,
    });
    if (cmd.validateCompleteness) {
      assertReadyForClosure(version, bundle.cutoffGrades, bundle.record);
      assertEnglishRecordCompletedForClosure(version, bundle.englishRecord);
      assertObservationsForRiskOrFailure({
        academicStatus: bundle.record.academicStatus,
        observations: bundle.record.observations,
      });
    }

    const next = await this.trackingDao.updateStatus(
      bundle.record.iesId,
      bundle.record.id,
      {
        status: cmd.targetStatus,
        ...(cmd.returnComment !== undefined && {
          returnComment: cmd.returnComment,
        }),
        ...(cmd.closedAt !== undefined && { closedAt: cmd.closedAt }),
      },
      tx,
    );
    await this.recordStatusAudit(
      bundle.record,
      next,
      cmd.reason,
      cmd.userId,
      tx,
    );
    await this.risk.evaluate(next, bundle.englishRecord?.passed ?? null, tx);

    return buildTrackingDetail({ ...bundle, record: next }, { model, version });
  }

  private recordStatusAudit(
    previous: TrackingRecord,
    next: TrackingRecord,
    reason: string | null,
    userId: string,
    tx: Transaction,
  ): Promise<void> {
    return this.audit.record(
      {
        userId,
        action: AuditAction.STATUS_CHANGE,
        entity: TRACKING_RECORD_AUDIT_ENTITY,
        entityId: previous.id,
        iesId: previous.iesId,
        studentId: previous.beneficiaryId,
        oldValue: { status: previous.status },
        newValue: {
          status: next.status,
          returnComment: next.returnComment,
          closedAt: next.closedAt,
        },
        reason,
      },
      tx,
    );
  }
}
