import type { PaginationQueryDto } from '../../src/common/dto/pagination-query.dto.js';
import { InMemoryStore } from '../../src/common/utils/in-memory-store.js';
import {
  ProgramDao,
  type NewProgram,
  type ProgramChanges,
  type ProgramCountByStatus,
  type ProgramFilter,
  type ProgramKey,
  type ProgramSlice,
} from '../../src/modules/programs/dao/program.dao.js';
import { ProgramBeneficiaryDao } from '../../src/modules/programs/dao/program-beneficiary.dao.js';
import type {
  IesSummary,
  Program,
} from '../../src/modules/programs/programs.types.js';

/** Programs in memory, over a fixed list of IES. */
export class InMemoryProgramDao extends ProgramDao {
  private readonly store = new InMemoryStore<Program>();
  private readonly ies = new Map<string, IesSummary>();

  addIes(ies: IesSummary): void {
    this.ies.set(ies.id, ies);
  }

  async create(data: NewProgram): Promise<Program> {
    const ies = this.ies.get(data.iesId);
    if (!ies) throw new Error(`IES ${data.iesId} does not exist.`);
    return this.store.insert({ ...data, ies });
  }

  async findById(id: string): Promise<Program | null> {
    return this.store.find((program) => program.id === id);
  }

  async findByKey({
    iesId,
    name,
    schedule,
  }: ProgramKey): Promise<Program | null> {
    return this.store.find(
      (program) =>
        program.iesId === iesId &&
        program.schedule === schedule &&
        program.name.toLowerCase() === name.toLowerCase(),
    );
  }

  async findPage(
    filter: ProgramFilter,
    { page, limit }: PaginationQueryDto,
  ): Promise<ProgramSlice> {
    const matches = this.store
      .filter((program) => matchesFilter(program, filter))
      .sort((a, b) => a.name.localeCompare(b.name));
    const start = (page - 1) * limit;
    return { data: matches.slice(start, start + limit), total: matches.length };
  }

  async countByStatus(iesId?: string): Promise<ProgramCountByStatus> {
    const programs = this.store.filter(
      (program) => iesId === undefined || program.iesId === iesId,
    );
    const active = programs.filter((program) => program.active).length;
    return { active, inactive: programs.length - active };
  }

  async update(id: string, changes: ProgramChanges): Promise<Program> {
    return this.store.update(id, changes);
  }

  async findIes(iesId: string): Promise<IesSummary | null> {
    return this.ies.get(iesId) ?? null;
  }
}

/** Beneficiary counts set by the test, per program and IES. */
export class FakeProgramBeneficiaryDao extends ProgramBeneficiaryDao {
  private readonly counts: Array<{
    iesId: string;
    programId: string;
    total: number;
  }> = [];

  set(iesId: string, programId: string, total: number): void {
    this.counts.push({ iesId, programId, total });
  }

  async countByProgram(iesIds?: string[]): Promise<Map<string, number>> {
    return new Map(
      this.counts
        .filter(({ iesId }) => iesIds === undefined || iesIds.includes(iesId))
        .map(({ programId, total }) => [programId, total]),
    );
  }
}

function matchesFilter(
  program: Program,
  { iesId, schedule, active, search }: ProgramFilter,
): boolean {
  return (
    (iesId === undefined || program.iesId === iesId) &&
    (schedule === undefined || program.schedule === schedule) &&
    (active === undefined || program.active === active) &&
    program.name.toLowerCase().includes(search?.toLowerCase() ?? '')
  );
}
