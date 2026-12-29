import { Injectable, NotFoundException } from '@nestjs/common';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { BeneficiaryDao } from '../dao/beneficiary.dao.js';
import { IesDirectory } from '../ies-directory.js';
import { ProgramDirectory } from '../program-directory.js';
import {
  assertProgramAccepts,
  type Enrollment,
} from '../rules/program-enrollment.js';

/** Checks that an IES and a program can receive a student in a semester. */
@Injectable()
export class EnrollmentService {
  constructor(
    private readonly beneficiaryDao: BeneficiaryDao,
    private readonly iesDirectory: IesDirectory,
    private readonly programs: ProgramDirectory,
  ) {}

  /** The IES must exist and the program must be active in it. */
  async assertAccepted(enrollment: Enrollment): Promise<void> {
    if (!(await this.iesDirectory.exists(enrollment.iesId))) {
      throw new NotFoundException(`IES "${enrollment.iesId}" does not exist.`);
    }

    assertProgramAccepts(
      enrollment,
      await this.programs.findById(enrollment.programId),
    );
  }

  /**
   * Checks the program again under a shared lock: one deactivated since
   * {@link assertAccepted} stops the write instead of receiving the student.
   */
  async assertStillAccepted(
    enrollment: Enrollment,
    tx: Transaction,
  ): Promise<void> {
    assertProgramAccepts(
      enrollment,
      await this.beneficiaryDao.findProgramForShare(enrollment.programId, tx),
    );
  }
}
