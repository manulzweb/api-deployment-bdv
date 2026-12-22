import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module.js';
import { PrismaReportDataDao } from './dao/prisma-report-data.dao.js';
import { PrismaReportExportDao } from './dao/prisma-report-export.dao.js';
import { ReportDataDao } from './dao/report-data.dao.js';
import { ReportExportDao } from './dao/report-export.dao.js';
import { ReportsController } from './reports.controller.js';
import { ReportExportQueryService } from './services/report-export-query.service.js';
import { ReportExportRequestService } from './services/report-export-request.service.js';
import { ReportExportRunner } from './services/report-export-runner.service.js';
import { ReportExportWorker } from './services/report-export-worker.service.js';

/** Institutional report exports generated in the background (BDV-020). */
@Module({
  imports: [StorageModule],
  controllers: [ReportsController],
  providers: [
    { provide: ReportExportDao, useClass: PrismaReportExportDao },
    { provide: ReportDataDao, useClass: PrismaReportDataDao },
    ReportExportRequestService,
    ReportExportQueryService,
    ReportExportRunner,
    ReportExportWorker,
  ],
})
export class ReportsModule {}
