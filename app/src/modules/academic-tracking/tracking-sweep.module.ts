import { Module } from '@nestjs/common';
import { EffectiveGradingModelDao } from './dao/effective-grading-model.dao.js';
import { PrismaEffectiveGradingModelDao } from './dao/prisma-effective-grading-model.dao.js';
import { PrismaTrackingGenerationDao } from './dao/prisma-tracking-generation.dao.js';
import { PrismaTrackingRecordDao } from './dao/prisma-tracking-record.dao.js';
import { TrackingGenerationDao } from './dao/tracking-generation.dao.js';
import { TrackingRecordDao } from './dao/tracking-record.dao.js';
import { TrackingGenerationService } from './services/tracking-generation.service.js';
import { TrackingSweep } from './services/tracking-sweep.service.js';

/** Creates the missing sheets. Only the worker process loads it. */
@Module({
  providers: [
    TrackingSweep,
    TrackingGenerationService,
    { provide: TrackingGenerationDao, useClass: PrismaTrackingGenerationDao },
    { provide: TrackingRecordDao, useClass: PrismaTrackingRecordDao },
    {
      provide: EffectiveGradingModelDao,
      useClass: PrismaEffectiveGradingModelDao,
    },
  ],
  exports: [TrackingSweep],
})
export class TrackingSweepModule {}
