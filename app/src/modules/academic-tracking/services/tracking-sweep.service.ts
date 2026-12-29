import { Injectable, Logger } from '@nestjs/common';
import { describeError } from '../../../common/utils/error-details.js';
import { TrackingGenerationDao } from '../dao/tracking-generation.dao.js';
import { TrackingGenerationService } from './tracking-generation.service.js';

/**
 * Creates the sheets that the opening of a period left missing: the process
 * stopped, an IES failed or its grading model was assigned later.
 */
@Injectable()
export class TrackingSweep {
  private readonly logger = new Logger(TrackingSweep.name);

  constructor(
    private readonly dao: TrackingGenerationDao,
    private readonly generation: TrackingGenerationService,
  ) {}

  async generateMissing(now = new Date()): Promise<void> {
    for (const target of await this.dao.findTargets(now)) {
      const place = `IES ${target.iesId} in period ${target.periodId}`;
      // One IES that fails must not stop the others; the next run retries it.
      try {
        const created = await this.generation.generateForIes(target, null);
        if (created > 0) {
          this.logger.log(`Created ${created} missing sheets for ${place}.`);
        }
      } catch (error) {
        this.logger.error(
          `Missing sheets not created for ${place}: ${describeError(error)}`,
        );
      }
    }
  }
}
