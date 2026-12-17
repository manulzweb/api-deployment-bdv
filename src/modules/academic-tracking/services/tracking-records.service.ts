import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import { BeneficiaryStatus } from '../../../common/enums/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import { AuditAction } from '../../../generated/prisma/enums.js';
import {
  TRACKING_RECORD_AUDIT_ENTITY,
  type CutoffGradeHistoryEntry,
  type TrackingRecordDetail,
} from '../academic-tracking.types.js';
import {
  DuplicateTrackingRecordError,
  TrackingRecordDao,
  type BeneficiaryTarget,
  type TrackingRecordBundle,
} from '../dao/tracking-record.dao.js';
import type { CreateTrackingRecordDto } from '../dto/create-tracking-record.dto.js';
import { TrackingContextService } from './tracking-context.service.js';

/** Creates and queries student tracking records and cutoff edit history. */
@Injectable()
export class TrackingRecordsService {
  constructor(
    private readonly trackingDao: TrackingRecordDao,
    private readonly context: TrackingContextService,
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

    const versionId = await this.context.resolveVersionId(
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
    return this.context.enrichDetail(bundle);
  }

  /** Returns a tracking record with its grading model structure and child rows. */
  async findOne(id: string, user: AuthUser): Promise<TrackingRecordDetail> {
    const bundle = await this.context.getAccessibleBundle(id, user);
    return this.context.enrichDetail(bundle);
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
    return this.context.enrichDetail(existing);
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
    return this.trackingDao.findCutoffHistory(cutoffId);
  }

  private async insertTrackingRecord(
    beneficiary: BeneficiaryTarget,
    periodId: string,
    versionId: string,
    userId: string,
  ): Promise<TrackingRecordBundle> {
    try {
      return await this.context.runInIes(beneficiary.iesId, async (tx) => {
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
      });
    } catch (error) {
      if (error instanceof DuplicateTrackingRecordError) {
        throw new ConflictException(error.message);
      }
      throw error;
    }
  }
}
