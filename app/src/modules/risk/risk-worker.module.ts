import { Module } from '@nestjs/common';
import { PrismaRiskDao } from './dao/prisma-risk.dao.js';
import { RiskDao } from './dao/risk.dao.js';
import { RiskEngine } from './services/risk-engine.service.js';
import { RiskWorker } from './services/risk-worker.service.js';

/** Recalculates the pending risks. Only the worker process loads it. */
@Module({
  providers: [
    { provide: RiskDao, useClass: PrismaRiskDao },
    RiskEngine,
    RiskWorker,
  ],
  exports: [RiskWorker],
})
export class RiskWorkerModule {}
