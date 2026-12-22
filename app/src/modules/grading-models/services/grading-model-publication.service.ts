import {
  invalidatingAfter,
  ReadCache,
} from '../../../common/ports/read-cache.js';
import { PassThroughReadCache } from '../../../common/utils/pass-through-caches.js';
import { Injectable, Optional } from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import { GradingModelVersionStatus } from '../../../common/enums/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import { TransactionRunner } from '../../../common/ports/transaction-runner.js';
import { GradingModelDao } from '../dao/grading-model.dao.js';
import {
  GRADING_MODEL_VERSION_AUDIT_ENTITY,
  type GradingModelVersionView,
} from '../grading-models.types.js';
import { assertPublishable } from '../rules/version-content.rules.js';
import {
  GradingModelsService,
  assertCatalogEditor,
  assertIsDraft,
} from './grading-models.service.js';

/** Publication of a DRAFT version (HU-BE-03.3). */
const GRADING_CACHE = 'grading-models';

@Injectable()
export class GradingModelPublicationService {
  constructor(
    private readonly gradingModels: GradingModelsService,
    private readonly gradingModelDao: GradingModelDao,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogger,
    @Optional()
    private readonly cache: ReadCache = new PassThroughReadCache(),
  ) {}

  /**
   * Checks the blocking rules (scale, weights that add up to 100…) and
   * freezes the version. It is put in force for an IES with an assignment.
   */
  async publish(id: string, user: AuthUser): Promise<GradingModelVersionView> {
    assertCatalogEditor(user);

    return invalidatingAfter(
      this.cache,
      GRADING_CACHE,
      this.transactions.run(async (tx) => {
        const current = await this.gradingModels.findVersion(id, tx);
        assertIsDraft(current);
        assertPublishable(current.model.modelType, current.version);

        const version = await this.gradingModelDao.changeStatus(
          id,
          {
            status: GradingModelVersionStatus.PUBLISHED,
            publishedById: user.id,
            publishedAt: new Date(),
          },
          tx,
        );
        await this.audit.record(
          {
            userId: user.id,
            action: 'STATUS_CHANGE',
            entity: GRADING_MODEL_VERSION_AUDIT_ENTITY,
            entityId: id,
            oldValue: current.version,
            newValue: version,
          },
          tx,
        );
        return { model: current.model, version };
      }),
    );
  }
}
