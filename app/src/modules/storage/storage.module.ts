import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { FileStorage, IesFolders } from '../../common/ports/file-storage.js';
import { ReportFileStorage } from '../../common/ports/report-file-storage.js';
import { LocalFileStorage } from './local-file-storage.js';
import { LocalReportFileStorage } from './local-report-file-storage.js';

/**
 * Private file storage of the API: one folder per IES on a volume that only
 * the API mounts, and the report exports on a second one. The files reach
 * the frontend only through the API.
 */
@Module({
  imports: [ConfigModule],
  providers: [
    LocalFileStorage,
    LocalReportFileStorage,
    { provide: FileStorage, useExisting: LocalFileStorage },
    { provide: IesFolders, useExisting: LocalFileStorage },
    { provide: ReportFileStorage, useExisting: LocalReportFileStorage },
  ],
  exports: [FileStorage, IesFolders, ReportFileStorage],
})
export class StorageModule {}
