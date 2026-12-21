import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { FileStorage, IesFolders } from '../../common/ports/file-storage.js';
import { LocalFileStorage } from './local-file-storage.js';

/**
 * Private file storage of the API: one folder per IES on a volume that only
 * the API mounts. The files reach the frontend only through the API.
 */
@Module({
  imports: [ConfigModule],
  providers: [
    LocalFileStorage,
    { provide: FileStorage, useExisting: LocalFileStorage },
    { provide: IesFolders, useExisting: LocalFileStorage },
  ],
  exports: [FileStorage, IesFolders],
})
export class StorageModule {}
