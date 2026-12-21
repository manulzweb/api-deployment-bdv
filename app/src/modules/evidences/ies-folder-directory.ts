import { ConflictException, Injectable } from '@nestjs/common';
import {
  iesStorageFolder,
  InvalidStorageFolderError,
} from '../../common/utils/ies-storage-folder.js';
import { IesService } from '../ies/ies.service.js';

/** Name of the storage folder of an IES: its NIT (see iesStorageFolder). */
export abstract class IesFolderDirectory {
  abstract folderOf(iesId: string): Promise<string>;
}

/** Reads the NIT through the public service of HU-01. */
@Injectable()
export class IesServiceFolderDirectory extends IesFolderDirectory {
  constructor(private readonly ies: IesService) {
    super();
  }

  async folderOf(iesId: string): Promise<string> {
    const ies = await this.ies.findById(iesId);
    // The beneficiary was found in this IES, so it exists.
    if (!ies) throw new Error(`IES ${iesId} does not exist.`);
    try {
      return iesStorageFolder(ies.taxId);
    } catch (error) {
      if (!(error instanceof InvalidStorageFolderError)) throw error;
      // A NIT stored before the current rule: it must be corrected first.
      throw new ConflictException(
        'The tax id of the IES must be corrected before it can store files.',
      );
    }
  }
}
