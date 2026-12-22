import { Module } from '@nestjs/common';
import { DashboardController } from './dashboard.controller.js';
import { DashboardService } from './dashboard.service.js';
import { DashboardDao } from './dao/dashboard.dao.js';
import { PrismaDashboardDao } from './dao/prisma-dashboard.dao.js';

@Module({
  controllers: [DashboardController],
  providers: [
    DashboardService,
    { provide: DashboardDao, useClass: PrismaDashboardDao },
  ],
})
export class DashboardModule {}
