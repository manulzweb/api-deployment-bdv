import { Injectable } from '@nestjs/common';
import type { Transaction } from '../../common/ports/transaction-runner.js';
import { IesService } from '../ies/ies.service.js';

/** Tells whether an IES exists, for the registration of a beneficiary. */
export abstract class IesDirectory {
  abstract exists(iesId: string, tx?: Transaction): Promise<boolean>;
}

/** Reads the IES through the public service of HU-01. */
@Injectable()
export class IesServiceDirectory extends IesDirectory {
  constructor(private readonly iesService: IesService) {
    super();
  }

  exists(iesId: string, tx?: Transaction): Promise<boolean> {
    return this.iesService.exists(iesId, tx);
  }
}
