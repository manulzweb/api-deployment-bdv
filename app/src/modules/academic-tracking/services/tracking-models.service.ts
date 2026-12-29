import { ConflictException, Injectable } from '@nestjs/common';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { GradingModelsService } from '../../grading-models/services/grading-models.service.js';
import type { TrackingRecordDetail } from '../academic-tracking.types.js';
import { EffectiveGradingModelDao } from '../dao/effective-grading-model.dao.js';
import type { TrackingRecordBundle } from '../dao/tracking-record.dao.js';
import { buildTrackingDetail } from '../rules/tracking-detail.js';

/** Finds the grading model that applies to a tracking record. */
@Injectable()
export class TrackingModelsService {
  constructor(
    private readonly effectiveModels: EffectiveGradingModelDao,
    private readonly gradingModels: GradingModelsService,
  ) {}

  findVersion(versionId: string) {
    return this.gradingModels.findVersion(versionId);
  }

  async resolveVersionId(
    iesId: string,
    programId: string,
    periodId: string,
    tx?: Transaction,
  ): Promise<string> {
    const versionId = await this.effectiveModels.findEffectiveVersionId(
      { iesId, programId, periodId },
      tx,
    );
    if (!versionId) {
      throw new ConflictException(
        `No published grading model is assigned to IES "${iesId}" and program "${programId}" for period "${periodId}".`,
      );
    }
    return versionId;
  }

  async enrichDetail(
    bundle: TrackingRecordBundle,
  ): Promise<TrackingRecordDetail> {
    return buildTrackingDetail(
      bundle,
      await this.findVersion(bundle.record.versionId),
    );
  }
}
