import { randomUUID } from 'node:crypto';
import type { PaginationQueryDto } from '../../src/common/dto/pagination-query.dto.js';
import { BeneficiaryStatus } from '../../src/common/enums/index.js';
import type {
  Beneficiary,
  BeneficiaryStatusChange,
} from '../../src/modules/beneficiaries/beneficiaries.types.js';
import {
  BeneficiaryDao,
  StaleBeneficiaryStatusError,
  type BeneficiaryChanges,
  type BeneficiaryFilter,
  type BeneficiaryRows,
  type NewBeneficiary,
} from '../../src/modules/beneficiaries/dao/beneficiary.dao.js';
import { IesDirectory } from '../../src/modules/beneficiaries/ies-directory.js';
import {
  ProgramDirectory,
  type ProgramReference,
} from '../../src/modules/beneficiaries/program-directory.js';

/** Test double: keeps rows in a map to exercise the service rules. */
export class InMemoryBeneficiaryDao extends BeneficiaryDao {
  /**
   * @param programsInDatabase  What the locked read of a program finds; pass
   *   the directory of the service, or another one to simulate a program
   *   changed after the service read it.
   */
  constructor(
    private readonly programsInDatabase: ProgramDirectory = new FakeProgramDirectory(),
  ) {
    super();
  }

  readonly rows = new Map<string, Beneficiary>();
  /** Status changes, without the registration row. */
  readonly history: BeneficiaryStatusChange[] = [];
  /** The first history row written by each create. */
  readonly registrationHistory: Array<{
    beneficiaryId: string;
    newStatus: BeneficiaryStatus;
    reason: string;
    effectiveDate: string;
    changedById: string;
  }> = [];
  readonly filters: BeneficiaryFilter[] = [];
  /** One entry per findById, with the transaction it received, if any. */
  readonly readTransactions: unknown[] = [];
  failNextCreateWith: Error | null = null;
  /** Runs between the read and the status write, to simulate a race. */
  beforeChangeStatus: (() => void) | null = null;

  async create(data: NewBeneficiary): Promise<Beneficiary> {
    if (this.failNextCreateWith) throw this.failNextCreateWith;

    const now = new Date();
    const created: Beneficiary = {
      id: randomUUID(),
      iesId: data.iesId,
      fullName: data.fullName,
      documentNumber: data.documentNumber,
      email: data.email,
      phone: data.phone,
      originSchool: data.originSchool,
      programId: data.programId,
      currentSemester: data.currentSemester,
      admissionDate: data.admissionDate,
      cohortYear: data.cohortYear,
      status: data.status,
      statusCause: data.statusCause,
      createdAt: now,
      updatedAt: now,
    };
    this.rows.set(created.id, created);
    this.registrationHistory.push({
      beneficiaryId: created.id,
      newStatus: created.status,
      reason: 'Initial registration',
      effectiveDate: created.admissionDate,
      changedById: data.changedById,
    });
    return created;
  }

  async findById(id: string, tx?: unknown): Promise<Beneficiary | null> {
    this.readTransactions.push(tx);
    return this.rows.get(id) ?? null;
  }

  /** One entry per locked read, with the transaction it received. */
  readonly lockedReads: unknown[] = [];

  /** Transactions that read a program under its shared lock. */
  readonly lockedPrograms: unknown[] = [];

  async findProgramForShare(
    programId: string,
    tx: unknown,
  ): Promise<ProgramReference | null> {
    this.lockedPrograms.push(tx);
    return this.programsInDatabase.findById(programId);
  }

  async findByIdForUpdate(
    id: string,
    tx: unknown,
  ): Promise<Beneficiary | null> {
    this.lockedReads.push(tx);
    return this.rows.get(id) ?? null;
  }

  /** IES whose schema does not exist yet. */
  readonly iesWithoutSchema = new Set<string>();

  async isIesReady(iesId: string): Promise<boolean> {
    return !this.iesWithoutSchema.has(iesId);
  }

  async isDocumentNumberRegistered(documentNumber: string): Promise<boolean> {
    return [...this.rows.values()].some(
      (row) => row.documentNumber === documentNumber,
    );
  }

  async findAll(
    filter: BeneficiaryFilter,
    { page, limit }: PaginationQueryDto,
  ): Promise<BeneficiaryRows> {
    this.filters.push(filter);
    const matches = [...this.rows.values()]
      .filter((row) => matchesFilter(row, filter))
      .sort((a, b) =>
        a.fullName === b.fullName
          ? a.id.localeCompare(b.id)
          : a.fullName.localeCompare(b.fullName),
      );
    return {
      data: matches.slice((page - 1) * limit, page * limit),
      total: matches.length,
    };
  }

  async update(id: string, changes: BeneficiaryChanges): Promise<Beneficiary> {
    return this.save(id, changes);
  }

  async updateSemester(
    id: string,
    currentSemester: number,
  ): Promise<Beneficiary> {
    return this.save(id, { currentSemester });
  }

  async changeStatus(
    id: string,
    change: BeneficiaryStatusChange,
  ): Promise<Beneficiary> {
    this.beforeChangeStatus?.();
    // Same compare-and-set the real DAO must apply.
    const stored = this.rows.get(id);
    if (
      stored?.status !== change.previousStatus ||
      stored.statusCause !== change.previousCause
    ) {
      throw new StaleBeneficiaryStatusError();
    }
    this.history.push(change);
    return this.save(id, {
      status: change.newStatus,
      statusCause: change.newCause,
    });
  }

  private save(id: string, changes: Partial<Beneficiary>): Beneficiary {
    const current = this.rows.get(id);
    if (!current) throw new Error(`Missing ${id}`);
    const updated = { ...current, ...changes, updatedAt: new Date() };
    this.rows.set(id, updated);
    return updated;
  }
}

export class FakeIesDirectory extends IesDirectory {
  readonly known = new Set(['ies-a', 'ies-b']);

  async exists(iesId: string): Promise<boolean> {
    return this.known.has(iesId);
  }
}

export class FakeProgramDirectory extends ProgramDirectory {
  readonly programs = new Map<string, ProgramReference>([
    ['program-a', reference('program-a', 'ies-a')],
    ['program-b', reference('program-b', 'ies-b')],
  ]);

  async findById(programId: string): Promise<ProgramReference | null> {
    return this.programs.get(programId) ?? null;
  }
}

/** Default reference of a synthetic program: active, ten semesters. */
export function reference(
  id: string,
  iesId: string,
  overrides: Partial<ProgramReference> = {},
): ProgramReference {
  return { id, iesId, active: true, durationSemesters: 10, ...overrides };
}

function matchesFilter(row: Beneficiary, filter: BeneficiaryFilter): boolean {
  if (filter.iesId !== undefined && row.iesId !== filter.iesId) return false;
  if (filter.programId !== undefined && row.programId !== filter.programId) {
    return false;
  }
  if (filter.status !== undefined && row.status !== filter.status) return false;
  if (filter.cohortYear !== undefined && row.cohortYear !== filter.cohortYear) {
    return false;
  }
  if (filter.search === undefined) return true;
  const search = filter.search.toLowerCase();
  return [row.fullName, row.documentNumber, row.email].some((value) =>
    value.toLowerCase().includes(search),
  );
}
