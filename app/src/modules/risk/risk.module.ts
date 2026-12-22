import { Module } from '@nestjs/common';
import { RiskEvaluator } from '../../common/ports/risk-evaluator.js';
import { RiskDao } from './dao/risk.dao.js';
import { PrismaRiskDao } from './dao/prisma-risk.dao.js';
import { RiskEngine } from './services/risk-engine.service.js';
import { RiskWorker } from './services/risk-worker.service.js';
import { RiskPolicyModule } from './risk-policy.module.js';
import { RiskController } from './risk.controller.js';
import { RiskExplanationController } from './controllers/risk-explanation.controller.js';
import { RiskPolicyController } from './controllers/risk-policy.controller.js';
import { RiskService } from './services/risk.service.js';

@Module({
  imports: [RiskPolicyModule],
  controllers: [
    RiskController,
    RiskExplanationController,
    RiskPolicyController,
  ],
  providers: [
    RiskService,
    { provide: RiskDao, useClass: PrismaRiskDao },
    RiskEngine,
    { provide: RiskEvaluator, useExisting: RiskEngine },
    RiskWorker,
  ],
  exports: [RiskEvaluator, RiskEngine],
})
export class RiskModule {}
