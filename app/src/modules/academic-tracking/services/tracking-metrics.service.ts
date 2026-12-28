import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { AuditAction } from '../../../generated/prisma/enums.js';
import {
  ENGLISH_RECORD_AUDIT_ENTITY,
  TRACKING_RECORD_AUDIT_ENTITY,
  type TrackingMutationResult,
} from '../academic-tracking.types.js';
import {
  TrackingRecordDao,
  type MetricsUpdate,
  type TrackingRecordBundle,
} from '../dao/tracking-record.dao.js';
import type { UpdateTrackingMetricsDto } from '../dto/update-tracking-metrics.dto.js';
import { GradeCalculator } from '../rules/grade-calculator.js';
import { buildTrackingDetail } from '../rules/tracking-detail.js';
import {
  assertEnglishUpdateAllowed,
  assertMetricsAllowed,
  detectLowAttendanceWarning,
} from '../rules/tracking-validation.rules.js';
import { TrackingContextService } from './tracking-context.service.js';
import { TrackingEvents } from './tracking-events.service.js';
import { TrackingModelsService } from './tracking-models.service.js';
import { TrackingRiskService } from './tracking-risk.service.js';

/** Updates attendance, failed subjects, merits, notes and conditional English. */
@Injectable()
export class TrackingMetricsService {
  constructor(
    private readonly trackingDao: TrackingRecordDao,
    private readonly gradeCalculator: GradeCalculator,
    private readonly context: TrackingContextService,
    private readonly models: TrackingModelsService,
    private readonly audit: AuditLogger,
    private readonly risk: TrackingRiskService,
    private readonly events: TrackingEvents,
  ) {}

  /** Updates metrics and conditional English, recalculating academic status. */
  async updateMetrics(
    recordId: string,
    dto: UpdateTrackingMetricsDto,
    user: AuthUser,
  ): Promise<TrackingMutationResult> {
    const initial = await this.context.getAccessibleBundle(recordId, user);
    await this.context.assertWritableForIes(
      initial.record.periodId,
      initial.record.iesId,
    );
    const { model, version } = await this.models.findVersion(
      initial.record.versionId,
    );
    assertMetricsAllowed(version, dto);
    assertEnglishUpdateAllowed(version, dto.englishRecord);
    const englishPayload = resolveEnglishPayload(version, dto.englishRecord);

    const result = await this.context.runInIes(
      initial.record.iesId,
      async (tx) => {
        const bundle = await this.context.lockEditableBundle(
          initial.record.iesId,
          recordId,
          tx,
        );
        const calc = this.gradeCalculator.calculate({
          model,
          version,
          cutoffGrades: bundle.cutoffGrades,
          attendancePct:
            dto.attendancePct === undefined
              ? bundle.record.attendancePct
              : dto.attendancePct,
          failedSubjects:
            dto.failedSubjects === undefined
              ? bundle.record.failedSubjects
              : dto.failedSubjects,
        });
        const updated = await this.trackingDao.updateMetrics(
          bundle.record.iesId,
          recordId,
          buildMetricsUpdate(dto, englishPayload, calc.academicStatus),
          tx,
        );
        await this.recordAuditLogs(
          bundle,
          updated,
          englishPayload !== undefined,
          user.id,
          tx,
        );
        await this.risk.evaluate(
          updated.record,
          updated.englishRecord?.passed ?? null,
          tx,
        );

        return {
          detail: buildTrackingDetail(updated, { model, version }),
          warnings: detectLowAttendanceWarning(
            version,
            updated.record.attendancePct,
          ),
        };
      },
    );

    await this.events.updated(result.detail.record, user.id);
    return result;
  }

  private async recordAuditLogs(
    previous: TrackingRecordBundle,
    updated: TrackingRecordBundle,
    englishUpdated: boolean,
    userId: string,
    tx: Transaction,
  ): Promise<void> {
    await this.audit.record(
      {
        userId,
        action: AuditAction.UPDATE,
        entity: TRACKING_RECORD_AUDIT_ENTITY,
        entityId: updated.record.id,
        iesId: updated.record.iesId,
        studentId: updated.record.beneficiaryId,
        oldValue: previous.record,
        newValue: updated.record,
      },
      tx,
    );
    if (!englishUpdated || updated.englishRecord === null) return;

    await this.audit.record(
      {
        userId,
        action: previous.englishRecord
          ? AuditAction.UPDATE
          : AuditAction.CREATE,
        entity: ENGLISH_RECORD_AUDIT_ENTITY,
        entityId: updated.englishRecord.id,
        iesId: updated.record.iesId,
        studentId: updated.record.beneficiaryId,
        oldValue: previous.englishRecord,
        newValue: updated.englishRecord,
      },
      tx,
    );
  }
}

function buildMetricsUpdate(
  dto: UpdateTrackingMetricsDto,
  englishPayload: MetricsUpdate['englishRecord'],
  academicStatus: MetricsUpdate['academicStatus'],
): MetricsUpdate {
  return {
    ...(dto.attendancePct !== undefined && {
      attendancePct: dto.attendancePct,
    }),
    ...(dto.failedSubjects !== undefined && {
      failedSubjects: dto.failedSubjects,
    }),
    ...(dto.merits !== undefined && { merits: dto.merits }),
    ...(dto.observations !== undefined && { observations: dto.observations }),
    ...(dto.recommendations !== undefined && {
      recommendations: dto.recommendations,
    }),
    ...(englishPayload !== undefined && { englishRecord: englishPayload }),
    academicStatus,
  };
}

function resolveEnglishPayload(
  version: { englishPassingGrade: number | null },
  input: UpdateTrackingMetricsDto['englishRecord'],
): MetricsUpdate['englishRecord'] {
  if (!input) return undefined;
  if (!input.applies) {
    return { applies: false, grade: null, passed: null, languageLevel: null };
  }
  const grade = input.grade ?? null;
  const passed =
    grade !== null && version.englishPassingGrade !== null
      ? grade >= version.englishPassingGrade
      : null;
  return {
    applies: true,
    grade,
    passed,
    languageLevel: input.languageLevel ?? null,
  };
}
