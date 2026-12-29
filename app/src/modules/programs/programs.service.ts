import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../common/decorators/index.js';
import type { Page } from '../../common/dto/page.js';
import {
  AuditLogWriter,
  type AuditRecordInput,
} from '../../common/ports/audit-log-writer.js';
import {
  TransactionRunner,
  type Transaction,
} from '../../common/ports/transaction-runner.js';
import { toAuditJson } from '../../common/utils/sanitize-audit-value.js';
import { toPage } from '../../common/utils/to-page.js';
import { ScopeService } from '../auth/index.js';
import type { CreateProgramDto } from './dto/create-program.dto.js';
import type {
  ProgramKpisQueryDto,
  ProgramQueryDto,
} from './dto/program-query.dto.js';
import type { UpdateProgramStatusDto } from './dto/update-program-status.dto.js';
import type { UpdateProgramDto } from './dto/update-program.dto.js';
import { ProgramBeneficiaryDao } from './dao/program-beneficiary.dao.js';
import { ProgramDao, type ProgramKey } from './dao/program.dao.js';
import type {
  Program,
  ProgramKpis,
  ProgramWithStats,
} from './programs.types.js';

const AUDIT_ENTITY = 'program';

/** Who changes a program and why, for the audit log. */
interface ChangeAuthor {
  user: AuthUser;
  reason?: string | null;
}

/** No IES is visible: a student, or an operator filtering another IES. */
const NO_IES = null;

@Injectable()
export class ProgramsService {
  constructor(
    private readonly programs: ProgramDao,
    private readonly beneficiaries: ProgramBeneficiaryDao,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogWriter,
    private readonly scope: ScopeService,
  ) {}

  /** Lists the programs within the user's scope, one page at a time. */
  async findAll(
    { page, limit, ...filter }: ProgramQueryDto,
    user: AuthUser,
  ): Promise<Page<ProgramWithStats>> {
    const iesId = visibleIes(user, filter.iesId);
    if (iesId === NO_IES) return toPage([], 0, { page, limit });

    const { data, total } = await this.programs.findPage(
      { ...filter, iesId },
      { page, limit },
    );
    return toPage(await this.withStats(data), total, { page, limit });
  }

  /** Totals for the summary cards, within the user's scope. */
  async getKpis(
    query: ProgramKpisQueryDto,
    user: AuthUser,
  ): Promise<ProgramKpis> {
    const iesId = visibleIes(user, query.iesId);
    if (iesId === NO_IES) {
      return { total: 0, active: 0, inactive: 0, linkedBeneficiaries: 0 };
    }

    const [{ active, inactive }, counts] = await Promise.all([
      this.programs.countByStatus(iesId),
      this.beneficiaries.countByProgram(
        iesId === undefined ? undefined : [iesId],
      ),
    ]);
    return {
      total: active + inactive,
      active,
      inactive,
      linkedBeneficiaries: sum(counts.values()),
    };
  }

  /**
   * Small program reference for other modules, without stats or user scope:
   * the caller applies its own scope before using it.
   */
  async findReference(
    id: string,
    tx?: Transaction,
  ): Promise<{
    id: string;
    iesId: string;
    active: boolean;
    durationSemesters: number;
  } | null> {
    const program = await this.programs.findById(id, tx);
    if (!program) return null;
    return {
      id: program.id,
      iesId: program.iesId,
      active: program.active,
      durationSemesters: program.durationSemesters,
    };
  }

  /** Answers 404 outside the user's scope, so the program is not revealed. */
  async findOne(id: string, user: AuthUser): Promise<ProgramWithStats> {
    const program = await this.getById(id);
    await this.scope.assertIesAccess(user, program.iesId);
    return this.findOneWithStats(program);
  }

  /** Registers an active program in an existing IES. */
  create(dto: CreateProgramDto, user: AuthUser): Promise<ProgramWithStats> {
    return this.transactions.run(async (tx) => {
      await this.assertIesExists(dto.iesId, tx);
      await this.assertKeyIsAvailable(dto, tx);

      const created = await this.programs.create({ ...dto, active: true }, tx);
      await this.record(
        { action: 'CREATE', current: null, updated: created },
        { user },
        tx,
      );
      return { ...created, beneficiaryCount: 0 };
    });
  }

  /** Edits the name, duration or schedule; the IES never changes. */
  async update(
    id: string,
    { reason, ...changes }: UpdateProgramDto,
    user: AuthUser,
  ): Promise<ProgramWithStats> {
    // Before writing: answering 503 after the commit would look like a failure.
    const beneficiaryCount = await this.countOf(id);
    const updated = await this.transactions.run(async (tx) => {
      const current = await this.getById(id, tx);
      await this.assertKeyIsAvailable(
        {
          iesId: current.iesId,
          name: changes.name ?? current.name,
          schedule: changes.schedule ?? current.schedule,
        },
        tx,
        id,
      );

      const result = await this.programs.update(id, changes, tx);
      await this.record(
        { action: 'UPDATE', current, updated: result },
        { user, reason },
        tx,
      );
      return result;
    });
    return { ...updated, beneficiaryCount };
  }

  /**
   * Activates or deactivates a program. Programs are never deleted: their
   * beneficiaries and grades keep pointing to them.
   */
  async updateStatus(
    id: string,
    { active, reason }: UpdateProgramStatusDto,
    user: AuthUser,
  ): Promise<ProgramWithStats> {
    // Before writing: answering 503 after the commit would look like a failure.
    const beneficiaryCount = await this.countOf(id);
    const updated = await this.transactions.run(async (tx) => {
      const current = await this.getById(id, tx);
      if (current.active === active) {
        throw new ConflictException(
          `The program is already ${active ? 'active' : 'inactive'}.`,
        );
      }

      const result = await this.programs.update(id, { active }, tx);
      await this.record(
        { action: 'STATUS_CHANGE', current, updated: result },
        { user, reason },
        tx,
      );
      return result;
    });
    return { ...updated, beneficiaryCount };
  }

  private async countOf(id: string): Promise<number> {
    const { beneficiaryCount } = await this.findOneWithStats(
      await this.getById(id),
    );
    return beneficiaryCount;
  }

  private async findOneWithStats(program: Program): Promise<ProgramWithStats> {
    const [withStats] = await this.withStats([program]);
    return withStats ?? { ...program, beneficiaryCount: 0 };
  }

  private async withStats(programs: Program[]): Promise<ProgramWithStats[]> {
    if (!programs.length) return [];

    const iesIds = [...new Set(programs.map((program) => program.iesId))];
    const counts = await this.beneficiaries.countByProgram(iesIds);
    return programs.map((program) => ({
      ...program,
      beneficiaryCount: counts.get(program.id) ?? 0,
    }));
  }

  private async getById(id: string, tx?: Transaction): Promise<Program> {
    const program = await this.programs.findById(id, tx);
    if (!program)
      throw new NotFoundException(`Program "${id}" does not exist.`);
    return program;
  }

  private async assertIesExists(iesId: string, tx: Transaction): Promise<void> {
    if (!(await this.programs.findIes(iesId, tx))) {
      throw new NotFoundException(`IES "${iesId}" does not exist.`);
    }
  }

  private async assertKeyIsAvailable(
    key: ProgramKey,
    tx: Transaction,
    ownId?: string,
  ): Promise<void> {
    const existing = await this.programs.findByKey(key, tx);
    if (existing && existing.id !== ownId) {
      throw new ConflictException(
        `The IES already has a program "${key.name}" with schedule ${key.schedule}.`,
      );
    }
  }

  private async record(
    change: {
      action: AuditRecordInput['action'];
      current: Program | null;
      updated: Program;
    },
    { user, reason }: ChangeAuthor,
    tx: Transaction,
  ): Promise<void> {
    await this.audit.record(
      {
        userId: user.id,
        userRole: user.role,
        iesId: change.updated.iesId,
        action: change.action,
        entity: AUDIT_ENTITY,
        entityId: change.updated.id,
        oldValue: toAuditJson(change.current),
        newValue: toAuditJson(change.updated),
        reason: reason ?? null,
      },
      tx,
    );
  }
}

/**
 * IES whose programs the user may see: `undefined` means every IES and
 * {@link NO_IES} none. An operator only sees its own IES.
 */
function visibleIes(
  user: AuthUser,
  requestedIesId?: string,
): string | undefined | typeof NO_IES {
  switch (user.scope.type) {
    case 'GLOBAL':
      return requestedIesId;
    case 'IES':
      if (requestedIesId && requestedIesId !== user.scope.iesId) return NO_IES;
      return user.scope.iesId;
    case 'STUDENT':
      return NO_IES;
  }
}

function sum(values: Iterable<number>): number {
  return [...values].reduce((total, value) => total + value, 0);
}
