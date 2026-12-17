import { Injectable } from '@nestjs/common';
import { ProgramsService } from '../programs/programs.service.js';

/** The part of an academic program a registration needs. */
export interface ProgramReference {
  id: string;
  iesId: string;
  active: boolean;
  durationSemesters: number;
}

/** Finds the academic program a beneficiary enrolls in. */
export abstract class ProgramDirectory {
  abstract findById(programId: string): Promise<ProgramReference | null>;
}

/** Reads the program through the public service of HU-02. */
@Injectable()
export class ProgramsServiceDirectory extends ProgramDirectory {
  constructor(private readonly programs: ProgramsService) {
    super();
  }

  findById(programId: string): Promise<ProgramReference | null> {
    return this.programs.findReference(programId);
  }
}
