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
  type TrackingRecord,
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
import { assertWritablePeriod } from '../rules/tracking-validation.rules.js';
import { TrackingContextService } from './tracking-context.service.js';
import { TrackingModelsService } from './tracking-models.service.js';

interface PromotedRecordParams {
  iesId: string;
  beneficiaryId: string;
  periodId: string;
  programId: string;
  semester: number;
  userId: string;
  requireAssignedModel?: boolean;
}

interface NewRecordParams {
  beneficiary: BeneficiaryTarget;
  periodId: string;
  versionId: string;
  userId: string;
}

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
    const target = { iesId: beneficiary.iesId, periodId: dto.periodId };
    const bundle = await this.context.writeInPeriod(target, (tx) =>
      this.insertTrackingRecord(
        { beneficiary, periodId: dto.periodId, versionId, userId: user.id },
        tx,
      ),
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
   * beneficiary enters an already-open target period (F6 #3). Everything runs
   * in `tx`: asking the pool for another connection while holding one can
   * leave every request waiting for the others.
   */
  async createForPromotion(
    params: PromotedRecordParams,
    tx?: Transaction,
  ): Promise<{ record: TrackingRecord; created: boolean } | null> {
    if (!tx) {
      return this.context.runInIes(params.iesId, (ownTx) =>
        this.createForPromotion(params, ownTx),
      );
    }
    const { iesId, beneficiaryId, periodId, programId } = params;
    const isOpen = await this.trackingDao.holdOpenPeriod(params, tx);
    const existing = await this.trackingDao.findByBeneficiaryAndPeriod(
      iesId,
      beneficiaryId,
      periodId,
      tx,
    );
    if (existing) {
      const record = isOpen
        ? await this.alignSemester(existing.record, params, tx)
        : existing.record;
      return { record, created: false };
    }
    assertWritablePeriod(isOpen);

    const versionId = await this.findVersionForPromotion(params, tx);
    if (!versionId) return null;
    const { record } = await this.insertTrackingRecord(
      {
        beneficiary: {
          id: beneficiaryId,
          iesId,
          programId,
          currentSemester: params.semester,
          status: BeneficiaryStatus.ACTIVE,
        },
        periodId,
        versionId,
        userId: params.userId,
      },
      tx,
    );
    return { record, created: true };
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

  /** Null when there is no model and the caller can go on without the sheet. */
  private async findVersionForPromotion(
    params: PromotedRecordParams,
    tx: Transaction,
  ): Promise<string | null> {
    try {
      return await this.models.resolveVersionId(
        params.iesId,
        params.programId,
        params.periodId,
        tx,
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
  }

  /**
   * A period that opened before the promotion already holds a record with the
   * previous semester: an OPEN one takes the new semester.
   */
  private async alignSemester(
    record: TrackingRecord,
    params: PromotedRecordParams,
    tx: Transaction,
  ): Promise<TrackingRecord> {
    if (record.status !== TrackingRecordStatus.OPEN) return record;
    if (record.semester === params.semester) return record;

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
    return updated.record;
  }

  private async insertTrackingRecord(
    { beneficiary, periodId, versionId, userId }: NewRecordParams,
    tx: Transaction,
  ): Promise<TrackingRecordBundle> {
    try {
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
    } catch (error) {
      if (error instanceof DuplicateTrackingRecordError) {
        throw new ConflictException(error.message);
      }
      throw error;
    }
  }
}
