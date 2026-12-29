import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import {
  BeneficiaryStatus,
  TrackingRecordStatus,
} from '../../../common/enums/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { AuditAction } from '../../../generated/prisma/enums.js';
import {
  TRACKING_RECORD_AUDIT_ENTITY,
  type CutoffGradeHistoryEntry,
  type TrackingRecordDetail,
} from '../academic-tracking.types.js';
import { CutoffGradeDao } from '../dao/cutoff-grade.dao.js';
import {
  DuplicateTrackingRecordError,
  TrackingRecordDao,
  type BeneficiaryTarget,
  type TrackingRecordBundle,
} from '../dao/tracking-record.dao.js';
import type { CreateTrackingRecordDto } from '../dto/create-tracking-record.dto.js';
import { TrackingContextService } from './tracking-context.service.js';
import { TrackingModelsService } from './tracking-models.service.js';

/** Creates and queries student tracking records and cutoff edit history. */
@Injectable()
export class TrackingRecordsService {
  constructor(
    private readonly trackingDao: TrackingRecordDao,
    private readonly cutoffDao: CutoffGradeDao,
    private readonly context: TrackingContextService,
    private readonly models: TrackingModelsService,
    private readonly audit: AuditLogger,
  ) {}

  /** Creates a tracking record for an ACTIVE beneficiary in an open period. */
  async create(
    dto: CreateTrackingRecordDto,
    user: AuthUser,
  ): Promise<TrackingRecordDetail> {
    const beneficiary = await this.context.getAccessibleBeneficiary(
      dto.beneficiaryId,
      user,
    );
    if (beneficiary.status !== BeneficiaryStatus.ACTIVE) {
      throw new ConflictException(
        `Beneficiary "${beneficiary.id}" is ${beneficiary.status}: only ACTIVE beneficiaries can open tracking records.`,
      );
    }

    await this.context.findPeriod(dto.periodId);
    await this.context.assertWritableForIes(dto.periodId, beneficiary.iesId);

    const versionId = await this.models.resolveVersionId(
      beneficiary.iesId,
      beneficiary.programId,
      dto.periodId,
    );
    const bundle = await this.insertTrackingRecord(
      beneficiary,
      dto.periodId,
      versionId,
      user.id,
    );
    return this.models.enrichDetail(bundle);
  }

  /** Returns a tracking record with its grading model structure and child rows. */
  async findOne(id: string, user: AuthUser): Promise<TrackingRecordDetail> {
    const bundle = await this.context.getAccessibleBundle(id, user);
    return this.models.enrichDetail(bundle);
  }

  /**
   * Opens the next-period tracking record idempotently when a promoted ACTIVE
   * beneficiary enters an already-open target period (F6 #3).
   */
  async createForPromotion(
    params: {
      iesId: string;
      beneficiaryId: string;
      periodId: string;
      programId: string;
      semester: number;
      userId: string;
      requireAssignedModel?: boolean;
    },
    tx?: Transaction,
  ): Promise<{ detail: TrackingRecordDetail; created: boolean } | null> {
    const existing = await this.trackingDao.findByBeneficiaryAndPeriod(
      params.iesId,
      params.beneficiaryId,
      params.periodId,
      tx,
    );
    if (existing) {
      const current = await this.alignSemester(existing, params, tx);
      return {
        detail: await this.models.enrichDetail(current),
        created: false,
      };
    }

    await this.context.findPeriod(params.periodId);
    await this.context.assertWritableForIes(params.periodId, params.iesId);

    let versionId: string;
    try {
      versionId = await this.models.resolveVersionId(
        params.iesId,
        params.programId,
        params.periodId,
      );
    } catch (error) {
      if (
        params.requireAssignedModel === false &&
        error instanceof ConflictException
      ) {
        return null;
      }
      throw error;
    }

    const bundle = await this.insertTrackingRecord(
      {
        id: params.beneficiaryId,
        iesId: params.iesId,
        programId: params.programId,
        currentSemester: params.semester,
        status: BeneficiaryStatus.ACTIVE,
      },
      params.periodId,
      versionId,
      params.userId,
      tx,
    );
    return { detail: await this.models.enrichDetail(bundle), created: true };
  }

  /** Returns the tracking record for `(beneficiaryId, periodId)`; never creates one. */
  async findForPeriod(
    beneficiaryId: string,
    periodId: string,
    user: AuthUser,
  ): Promise<TrackingRecordDetail> {
    const beneficiary = await this.context.getAccessibleBeneficiary(
      beneficiaryId,
      user,
    );
    const existing = await this.trackingDao.findByBeneficiaryAndPeriod(
      beneficiary.iesId,
      beneficiary.id,
      periodId,
    );
    if (!existing) {
      throw new NotFoundException(
        `Tracking record for beneficiary "${beneficiaryId}" in period "${periodId}" does not exist.`,
      );
    }
    return this.models.enrichDetail(existing);
  }

  /** Returns chronological audit history for one cutoff grade of a record. */
  async getCutoffHistory(
    recordId: string,
    cutoffId: string,
    user: AuthUser,
  ): Promise<CutoffGradeHistoryEntry[]> {
    const bundle = await this.context.getAccessibleBundle(recordId, user);
    const exists = bundle.cutoffGrades.some((item) => item.id === cutoffId);
    if (!exists) {
      throw new NotFoundException(
        `Cutoff grade "${cutoffId}" does not belong to tracking record "${recordId}".`,
      );
    }
    return this.cutoffDao.findCutoffHistory(cutoffId);
  }

  /**
   * A period that opened before the promotion already holds a record with the
   * previous semester: an OPEN one takes the new semester.
   */
  private async alignSemester(
    bundle: TrackingRecordBundle,
    params: { iesId: string; semester: number; userId: string },
    existingTx?: Transaction,
  ): Promise<TrackingRecordBundle> {
    const { record } = bundle;
    if (record.status !== TrackingRecordStatus.OPEN) return bundle;
    if (record.semester === params.semester) return bundle;

    const write = async (tx: Transaction) => {
      const updated = await this.trackingDao.updateSemester(
        params.iesId,
        record.id,
        params.semester,
        tx,
      );
      await this.audit.record(
        {
          userId: params.userId,
          action: AuditAction.UPDATE,
          entity: TRACKING_RECORD_AUDIT_ENTITY,
          entityId: record.id,
          iesId: params.iesId,
          studentId: record.beneficiaryId,
          oldValue: { semester: record.semester },
          newValue: { semester: params.semester },
        },
        tx,
      );
      return updated;
    };
    return existingTx
      ? write(existingTx)
      : this.context.runInIes(params.iesId, write);
  }

  private async insertTrackingRecord(
    beneficiary: BeneficiaryTarget,
    periodId: string,
    versionId: string,
    userId: string,
    existingTx?: Transaction,
  ): Promise<TrackingRecordBundle> {
    const write = async (tx: Transaction) => {
      const created = await this.trackingDao.create(
        {
          iesId: beneficiary.iesId,
          beneficiaryId: beneficiary.id,
          periodId,
          programId: beneficiary.programId,
          semester: beneficiary.currentSemester,
          versionId,
        },
        tx,
      );
      await this.audit.record(
        {
          userId,
          action: AuditAction.CREATE,
          entity: TRACKING_RECORD_AUDIT_ENTITY,
          entityId: created.record.id,
          iesId: beneficiary.iesId,
          studentId: beneficiary.id,
          newValue: created.record,
        },
        tx,
      );
      return created;
    };
    try {
      return existingTx
        ? await write(existingTx)
        : await this.context.runInIes(beneficiary.iesId, write);
    } catch (error) {
      if (error instanceof DuplicateTrackingRecordError) {
        throw new ConflictException(error.message);
      }
      throw error;
    }
  }
}
