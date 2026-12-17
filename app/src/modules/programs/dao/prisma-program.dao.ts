import { Injectable } from '@nestjs/common';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import { ProgramSchedule } from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { transactionClient } from '../../../database/transaction-client.js';
import { conflictOnDuplicate } from '../../../database/unique-conflict.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import type { IesSummary, Program } from '../programs.types.js';
import {
  ProgramDao,
  type NewProgram,
  type ProgramChanges,
  type ProgramCountByStatus,
  type ProgramFilter,
  type ProgramKey,
  type ProgramSlice,
} from './program.dao.js';

const DUPLICATE_PROGRAM =
  'The IES already has a program with that name and schedule.';

const withIes = {
  ies: { select: { id: true, name: true } },
} satisfies Prisma.ProgramInclude;

type ProgramRow = Prisma.ProgramGetPayload<{ include: typeof withIes }>;

/** Programs stored in the `programs` table. */
@Injectable()
export class PrismaProgramDao extends ProgramDao {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async create(data: NewProgram, tx?: Transaction): Promise<Program> {
    const row = await conflictOnDuplicate(
      transactionClient(this.prisma, tx).program.create({
        data,
        include: withIes,
      }),
      DUPLICATE_PROGRAM,
    );
    return toProgram(row);
  }

  async findById(id: string, tx?: Transaction): Promise<Program | null> {
    const row = await transactionClient(this.prisma, tx).program.findUnique({
      where: { id },
      include: withIes,
    });
    return row && toProgram(row);
  }

  async findByKey(
    { iesId, name, schedule }: ProgramKey,
    tx?: Transaction,
  ): Promise<Program | null> {
    const row = await transactionClient(this.prisma, tx).program.findFirst({
      where: {
        iesId,
        schedule,
        name: { equals: name, mode: 'insensitive' },
      },
      include: withIes,
    });
    return row && toProgram(row);
  }

  async findPage(
    filter: ProgramFilter,
    { page, limit }: PaginationQueryDto,
  ): Promise<ProgramSlice> {
    const where = toWhere(filter);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.program.findMany({
        where,
        include: withIes,
        orderBy: [{ ies: { name: 'asc' } }, { name: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.program.count({ where }),
    ]);
    return { data: rows.map(toProgram), total };
  }

  async countByStatus(iesId?: string): Promise<ProgramCountByStatus> {
    const groups = await this.prisma.program.groupBy({
      by: ['active'],
      where: { iesId },
      _count: { _all: true },
    });
    const countOf = (active: boolean): number =>
      groups.find((group) => group.active === active)?._count._all ?? 0;

    return { active: countOf(true), inactive: countOf(false) };
  }

  async update(
    id: string,
    changes: ProgramChanges,
    tx?: Transaction,
  ): Promise<Program> {
    const row = await conflictOnDuplicate(
      transactionClient(this.prisma, tx).program.update({
        where: { id },
        data: changes,
        include: withIes,
      }),
      DUPLICATE_PROGRAM,
    );
    return toProgram(row);
  }

  findIes(iesId: string, tx?: Transaction): Promise<IesSummary | null> {
    return transactionClient(this.prisma, tx).ies.findUnique({
      where: { id: iesId },
      select: { id: true, name: true },
    });
  }
}

function toWhere({
  iesId,
  schedule,
  active,
  search,
}: ProgramFilter): Prisma.ProgramWhereInput {
  return {
    iesId,
    schedule,
    active,
    ...(search && { name: { contains: search, mode: 'insensitive' } }),
  };
}

function toProgram(row: ProgramRow): Program {
  return {
    id: row.id,
    iesId: row.iesId,
    ies: row.ies,
    name: row.name,
    durationSemesters: row.durationSemesters,
    schedule: ProgramSchedule[row.schedule],
    active: row.active,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
