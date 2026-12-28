import { Module } from '@nestjs/common';
import { ReportFileStorage } from '../../common/ports/report-file-storage.js';
import { LocalReportFileStorage } from '../storage/local-report-file-storage.js';
import { PrismaReportDataDao } from './dao/prisma-report-data.dao.js';
import { PrismaReportExportDao } from './dao/prisma-report-export.dao.js';
import { ReportDataDao } from './dao/report-data.dao.js';
import { ReportExportDao } from './dao/report-export.dao.js';
import { ReportExportRunner } from './services/report-export-runner.service.js';
import { ReportExportWorker } from './services/report-export-worker.service.js';

/**
 * Generates the requested reports. Only the worker process loads it. It binds
 * the report files alone: the worker has no access to the evidences.
 */
@Module({
  providers: [
    { provide: ReportFileStorage, useClass: LocalReportFileStorage },
    { provide: ReportExportDao, useClass: PrismaReportExportDao },
    { provide: ReportDataDao, useClass: PrismaReportDataDao },
    ReportExportRunner,
    ReportExportWorker,
  ],
  exports: [ReportExportWorker],
})
export class ReportWorkerModule {}
