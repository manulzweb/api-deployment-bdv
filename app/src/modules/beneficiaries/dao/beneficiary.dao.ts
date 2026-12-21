import type { BaseEntity } from '../../../common/entities/base.entity.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type { BeneficiaryQueryDto } from '../dto/beneficiary-query.dto.js';
import type { ProgramReference } from '../program-directory.js';
import type {
  Beneficiary,
  BeneficiaryStatusChange,
} from '../beneficiaries.types.js';

/** A new beneficiary plus the user who writes its first history row. */
export type NewBeneficiary = Omit<Beneficiary, keyof BaseEntity> & {
  changedById: string;
};

/** Fields the update endpoint may change. */
export type BeneficiaryChanges = Partial<
  Pick<
    Beneficiary,
    | 'fullName'
    | 'email'
    | 'phone'
    | 'sex'
    | 'originSchool'
    | 'admissionDate'
    | 'currentSemester'
    | 'programId'
  >
>;

/** Filters of the list, already restricted to the user's scope. */
export type BeneficiaryFilter = Omit<BeneficiaryQueryDto, 'page' | 'limit'>;

export interface BeneficiaryRows {
  data: Beneficiary[];
  total: number;
}

/**
 * Thrown by {@link BeneficiaryDao.create} when the database rejects the
 * document number because it already exists in any IES (unique index of
 * `public.beneficiary_index`). Other database errors must not use it.
 */
export class DuplicateDocumentNumberError extends Error {
  constructor() {
    super('The document number is already registered.');
    this.name = DuplicateDocumentNumberError.name;
  }
}

/**
 * Thrown by {@link BeneficiaryDao.changeStatus} when the stored status is no
 * longer `previousStatus`: another request changed it after it was read.
 */
export class StaleBeneficiaryStatusError extends Error {
  constructor() {
    super('The beneficiary status changed after it was read.');
    this.name = StaleBeneficiaryStatusError.name;
  }
}

/** Thrown when the public index no longer points to a beneficiary row. */
export class BeneficiaryNotFoundError extends Error {
  constructor(id: string) {
    super(`Beneficiary "${id}" does not exist.`);
    this.name = BeneficiaryNotFoundError.name;
  }
}

/**
 * Data access for beneficiaries. Each one lives in the schema of its IES; the
 * implementation picks the schema from trusted data, never from the client.
 */
export abstract class BeneficiaryDao {
  /** Throws {@link DuplicateDocumentNumberError} on a duplicate document. */
  abstract create(data: NewBeneficiary, tx?: Transaction): Promise<Beneficiary>;
  abstract findById(id: string, tx?: Transaction): Promise<Beneficiary | null>;
  /**
   * Loads the beneficiary inside `tx` and locks its row (`SELECT ... FOR
   * UPDATE`) until the transaction ends, so two edits of the same record run
   * one after the other and each one audits the values the other left.
   */
  abstract findByIdForUpdate(
    id: string,
    tx: Transaction,
  ): Promise<Beneficiary | null>;
  /**
   * Reads the program inside `tx` and holds a shared lock on its row (`FOR
   * SHARE`) until the transaction ends: a concurrent deactivation either
   * waits for this registration or is seen by it, never slips in between.
   */
  abstract findProgramForShare(
    programId: string,
    tx: Transaction,
  ): Promise<ProgramReference | null>;
  /**
   * Whether the schema of the IES already exists, so beneficiaries can be
   * stored in it. Reads only: it creates nothing.
   */
  abstract isIesReady(iesId: string): Promise<boolean>;
  /** Looks in every IES, through the global beneficiary index. */
  abstract isDocumentNumberRegistered(
    documentNumber: string,
    tx?: Transaction,
  ): Promise<boolean>;
  /**
   * One page of matches sorted by full name and then id, so the order is
   * stable. `search` matches the name, the document number or the email.
   */
  abstract findAll(
    filter: BeneficiaryFilter,
    pagination: PaginationQueryDto,
  ): Promise<BeneficiaryRows>;
  abstract update(
    id: string,
    changes: BeneficiaryChanges,
    tx?: Transaction,
  ): Promise<Beneficiary>;
  /** Updates only `currentSemester` during semester promotion. */
  abstract updateSemester(
    id: string,
    currentSemester: number,
    tx?: Transaction,
  ): Promise<Beneficiary>;
  /**
   * Saves the new status and its history row in the same transaction, only
   * if the stored status still equals `change.previousStatus` (for example
   * `UPDATE … WHERE id = $1 AND status = $2`); otherwise it writes nothing
   * and throws {@link StaleBeneficiaryStatusError}.
   */
  abstract changeStatus(
    id: string,
    change: BeneficiaryStatusChange,
    tx?: Transaction,
  ): Promise<Beneficiary>;
}
