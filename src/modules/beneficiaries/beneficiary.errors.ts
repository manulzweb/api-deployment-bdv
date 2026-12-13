import { ConflictException } from '@nestjs/common';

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
