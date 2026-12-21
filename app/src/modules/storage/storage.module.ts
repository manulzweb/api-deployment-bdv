import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { FileStorage, IesFolders } from '../../common/ports/file-storage.js';
import { MalwareScanner } from '../../common/ports/malware-scanner.js';
import { ClamAvScanner } from './clamav-scanner.js';
import { LocalFileStorage } from './local-file-storage.js';

/**
 * Private file storage of the API: one folder per IES on a volume that only
 * the API mounts. The files reach the frontend only through the API, and are
 * scanned for malware before they are written.
 */
@Module({
  imports: [ConfigModule],
  providers: [
    LocalFileStorage,
    { provide: FileStorage, useExisting: LocalFileStorage },
    { provide: IesFolders, useExisting: LocalFileStorage },
    { provide: MalwareScanner, useClass: ClamAvScanner },
  ],
  exports: [FileStorage, IesFolders, MalwareScanner],
})
export class StorageModule {}
