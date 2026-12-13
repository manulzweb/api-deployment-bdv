import { randomUUID } from 'node:crypto';
import type { PaginationQueryDto } from '../../src/common/dto/pagination-query.dto.js';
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
export class FakeBeneficiaryDao extends BeneficiaryDao {
  readonly rows = new Map<string, Beneficiary>();
  readonly history: BeneficiaryStatusChange[] = [];
  readonly filters: BeneficiaryFilter[] = [];
  failNextCreateWith: Error | null = null;
  /** Runs between the read and the status write, to simulate a race. */
  beforeChangeStatus: (() => void) | null = null;

  async create(data: NewBeneficiary): Promise<Beneficiary> {
    if (this.failNextCreateWith) throw this.failNextCreateWith;
    const now = new Date();
    const created = {
      ...data,
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
    };
    this.rows.set(created.id, created);
    return created;
  }

  async findById(id: string): Promise<Beneficiary | null> {
    return this.rows.get(id) ?? null;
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
    const matches = [...this.rows.values()].filter(
      (row) => filter.iesId === undefined || row.iesId === filter.iesId,
    );
    return {
      data: matches.slice((page - 1) * limit, page * limit),
      total: matches.length,
    };
  }

  async update(id: string, changes: BeneficiaryChanges): Promise<Beneficiary> {
    return this.save(id, changes);
  }

  async changeStatus(
    id: string,
    change: BeneficiaryStatusChange,
  ): Promise<Beneficiary> {
    this.beforeChangeStatus?.();
    // Same compare-and-set the real DAO must apply.
    if (this.rows.get(id)?.status !== change.previousStatus) {
      throw new StaleBeneficiaryStatusError();
    }
    this.history.push(change);
    return this.save(id, { status: change.newStatus });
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
    ['program-a', { id: 'program-a', iesId: 'ies-a' }],
    ['program-b', { id: 'program-b', iesId: 'ies-b' }],
  ]);

  async findById(programId: string): Promise<ProgramReference | null> {
    return this.programs.get(programId) ?? null;
  }
}
