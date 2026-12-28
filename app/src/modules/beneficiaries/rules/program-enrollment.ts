import { NotFoundException } from '@nestjs/common';
import {
  InactiveProgramException,
  SemesterOutOfRangeException,
} from '../beneficiary.errors.js';
import type { ProgramReference } from '../program-directory.js';

/** Where a beneficiary studies. */
export interface Enrollment {
  iesId: string;
  programId: string;
  currentSemester: number;
}

/** The program must exist in the IES, be active and have the semester. */
export function assertProgramAccepts(
  { iesId, programId, currentSemester }: Enrollment,
  program: ProgramReference | null,
): void {
  if (!program || program.iesId !== iesId) {
    throw new NotFoundException(
      `Program "${programId}" does not exist in IES "${iesId}".`,
    );
  }
  if (!program.active) throw new InactiveProgramException(programId);
  if (currentSemester > program.durationSemesters) {
    throw new SemesterOutOfRangeException(
      currentSemester,
      program.durationSemesters,
    );
  }
}
