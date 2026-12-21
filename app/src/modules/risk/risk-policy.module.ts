import { Module } from '@nestjs/common';
import { PolicyDao } from './dao/policy.dao.js';
import { PrismaPolicyDao } from './dao/prisma-policy.dao.js';
import { RiskPolicyService } from './services/risk-policy.service.js';

@Module({
  providers: [
    { provide: PolicyDao, useClass: PrismaPolicyDao },
    RiskPolicyService,
  ],
  exports: [RiskPolicyService],
})
export class RiskPolicyModule {}
