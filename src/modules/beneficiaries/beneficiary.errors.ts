import { BadRequestException, ConflictException } from '@nestjs/common';

/**
 * 409 for a document number already registered in any IES. It keeps the
 * standard ConflictException body, so the HTTP contract does not change; its
 * own class lets the bulk import tell it apart from any other conflict.
 */
export class DuplicateDocumentNumberException extends ConflictException {
  constructor() {
    super('A beneficiary with this document number is already registered.');
  }
}

/** 409 when an email is already attached to an account. */
export class EmailInUseException extends ConflictException {
  constructor() {
    super('An account with this email is already registered.');
  }
}

/** 409 for a program that exists but cannot accept a new beneficiary. */
export class InactiveProgramException extends ConflictException {
  constructor(programId: string) {
    super(`Program "${programId}" is inactive.`);
  }
}

/** 409 for an IES whose tenant schema has not been created yet. */
export class IesNotReadyException extends ConflictException {
  constructor(iesId: string) {
    super(`IES "${iesId}" is not ready to register beneficiaries yet.`);
  }
}

/** 400 when the requested semester is beyond the program's duration. */
export class SemesterOutOfRangeException extends BadRequestException {
  constructor(semester: number, durationSemesters: number) {
    super(
      `Semester ${semester} exceeds the program duration of ${durationSemesters} semesters.`,
    );
  }
}
