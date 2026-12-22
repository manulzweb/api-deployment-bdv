import { Module } from '@nestjs/common';
import { HealthController } from './health.controller.js';
import { DatabaseProbeDao } from './dao/database-probe.dao.js';
import { PrismaDatabaseProbeDao } from './dao/prisma-database-probe.dao.js';
import { HealthService } from './health.service.js';

@Module({
  controllers: [HealthController],
  providers: [
    HealthService,
    { provide: DatabaseProbeDao, useClass: PrismaDatabaseProbeDao },
  ],
})
export class HealthModule {}
