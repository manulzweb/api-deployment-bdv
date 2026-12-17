import type { BaseEntity } from '../../../common/entities/base.entity.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type { ProgramSchedule } from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type { IesSummary, Program } from '../programs.types.js';

export type NewProgram = Omit<Program, keyof BaseEntity | 'ies'>;

export type ProgramChanges = Partial<Omit<NewProgram, 'iesId'>>;

export interface ProgramFilter {
  iesId?: string;
  schedule?: ProgramSchedule;
  active?: boolean;
  search?: string;
}

/** What makes a program unique: its IES, name and schedule. */
export interface ProgramKey {
  iesId: string;
  name: string;
  schedule: ProgramSchedule;
}

export interface ProgramSlice {
  data: Program[];
  total: number;
}

export interface ProgramCountByStatus {
  active: number;
  inactive: number;
}

export abstract class ProgramDao {
  abstract create(data: NewProgram, tx?: Transaction): Promise<Program>;
  abstract findById(id: string, tx?: Transaction): Promise<Program | null>;
  /** Compares the name ignoring case. */
  abstract findByKey(
    key: ProgramKey,
    tx?: Transaction,
  ): Promise<Program | null>;
  /** Returns one page of the matches, sorted by IES name and program name. */
  abstract findPage(
    filter: ProgramFilter,
    pagination: PaginationQueryDto,
  ): Promise<ProgramSlice>;
  /** Counts the programs of one IES, or of every IES when omitted. */
  abstract countByStatus(iesId?: string): Promise<ProgramCountByStatus>;
  abstract update(
    id: string,
    changes: ProgramChanges,
    tx?: Transaction,
  ): Promise<Program>;
  /** The IES a new program points to, or null when it does not exist. */
  abstract findIes(iesId: string, tx?: Transaction): Promise<IesSummary | null>;
}
