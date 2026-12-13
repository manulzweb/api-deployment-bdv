import { Injectable, NotImplementedException } from '@nestjs/common';
import type { Transaction } from '../../common/ports/transaction-runner.js';

/** The part of an academic program a registration needs. */
export interface ProgramReference {
  id: string;
  iesId: string;
}

/** Finds the academic program a beneficiary enrolls in. */
export abstract class ProgramDirectory {
  abstract findById(
    programId: string,
    tx?: Transaction,
  ): Promise<ProgramReference | null>;
}

/**
 * Bound until the programs of an IES (HU-01) offer a public interface. It
 * answers 501 rather than accepting a program nobody checked.
 */
@Injectable()
export class PendingProgramDirectory extends ProgramDirectory {
  findById(): Promise<ProgramReference | null> {
    throw new NotImplementedException(
      'Academic program lookup is not implemented yet.',
    );
  }
}
