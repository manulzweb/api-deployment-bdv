import { Injectable, Logger } from '@nestjs/common';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import { TenantTransactionRunner } from '../../../common/ports/tenant-transaction-runner.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { AuditAction } from '../../../generated/prisma/enums.js';
import { TRACKING_RECORD_AUDIT_ENTITY } from '../academic-tracking.types.js';
import {
  EffectiveGradingModelDao,
  pickEffectiveVersionId,
  type ActiveModelAssignment,
} from '../dao/effective-grading-model.dao.js';
import {
  TrackingGenerationDao,
  type GenerationTarget,
  type StudentWithoutRecord,
} from '../dao/tracking-generation.dao.js';
import {
  TrackingRecordDao,
  type NewTrackingRecord,
} from '../dao/tracking-record.dao.js';

/** Students per transaction: far from the 5 s after which Prisma cancels it. */
const BATCH_SIZE = 200;

/**
 * Creates the missing sheets of an IES in a period, in batches. Each batch is
 * saved on its own and only looks for students without a sheet, so it can stop
 * at any point, run again or run twice at once.
 */
@Injectable()
export class TrackingGenerationService {
  private readonly logger = new Logger(TrackingGenerationService.name);

  constructor(
    private readonly generation: TrackingGenerationDao,
    private readonly trackingDao: TrackingRecordDao,
    private readonly effectiveModels: EffectiveGradingModelDao,
    private readonly transactions: TenantTransactionRunner,
    private readonly audit: AuditLogger,
  ) {}

  /** `userId` is null when the system creates them. Returns how many. */
  async generateForIes(
    target: GenerationTarget,
    userId: string | null,
  ): Promise<number> {
    let created = 0;
    let withoutModel = 0;
    let afterId: string | undefined;
    let students: StudentWithoutRecord[];
    do {
      // Read again on each batch: a new version may be assigned meanwhile.
      const assignments =
        await this.effectiveModels.findEffectiveAssignmentsForIes(target);
      let saved = 0;
      let skipped = 0;
      students = await this.transactions.run(target.iesId, async (tx) => {
        if (!(await this.trackingDao.holdOpenPeriod(target, tx))) return [];
        const batch = await this.generation.findStudentsWithoutRecord(
          target,
          { afterId, take: BATCH_SIZE },
          tx,
        );
        const records = toNewRecords(batch, target, assignments);
        saved = await this.save(target.iesId, records, userId, tx);
        skipped = batch.length - records.length;
        return batch;
      });
      created += saved;
      withoutModel += skipped;
      afterId = students.at(-1)?.id;
    } while (students.length === BATCH_SIZE);

    if (withoutModel > 0) {
      this.logger.warn(
        `${withoutModel} active students of IES ${target.iesId} have no sheet in period ${target.periodId}: no grading model is assigned to them.`,
      );
    }
    return created;
  }

  private async save(
    iesId: string,
    records: NewTrackingRecord[],
    userId: string | null,
    tx: Transaction,
  ): Promise<number> {
    const created = await this.trackingDao.createManyForPeriod(
      iesId,
      records,
      tx,
    );
    for (const record of created) {
      await this.audit.record(
        {
          userId,
          action: AuditAction.CREATE,
          entity: TRACKING_RECORD_AUDIT_ENTITY,
          entityId: record.id,
          iesId,
          studentId: record.beneficiaryId,
          newValue: record,
        },
        tx,
      );
    }
    return created.length;
  }
}

/** Students whose program and IES have no model are left out. */
function toNewRecords(
  students: StudentWithoutRecord[],
  { iesId, periodId }: GenerationTarget,
  assignments: readonly ActiveModelAssignment[],
): NewTrackingRecord[] {
  return students.flatMap(({ id, programId, currentSemester }) => {
    const versionId = pickEffectiveVersionId(assignments, programId);
    if (!versionId) return [];
    return [
      {
        iesId,
        beneficiaryId: id,
        periodId,
        programId,
        semester: currentSemester,
        versionId,
      },
    ];
  });
}
