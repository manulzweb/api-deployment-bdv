import { Module } from '@nestjs/common';
import { RiskOverviewController } from './controllers/risk-overview.controller.js';
import { PrismaRiskOverviewDao } from './dao/prisma-risk-overview.dao.js';
import { RiskOverviewDao } from './dao/risk-overview.dao.js';
import { RiskOverviewService } from './services/risk-overview.service.js';

@Module({
  controllers: [RiskOverviewController],
  providers: [
    RiskOverviewService,
    { provide: RiskOverviewDao, useClass: PrismaRiskOverviewDao },
  ],
})
export class RiskOverviewModule {}
