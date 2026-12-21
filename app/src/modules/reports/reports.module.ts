import { Module } from '@nestjs/common';
import { ReportsController } from './reports.controller.js';
import { ReportsDao } from './dao/reports.dao.js';
import { ReportsService } from './reports.service.js';
@Module({
  controllers: [ReportsController],
  providers: [ReportsDao, ReportsService],
})
export class ReportsModule {}
