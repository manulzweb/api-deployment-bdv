import { Injectable } from '@nestjs/common';
import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import { randomBytes } from 'node:crypto';
import { IesStatus } from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { transactionClient } from '../../../database/transaction-client.js';
import { conflictOnDuplicate } from '../../../database/unique-conflict.js';
import { Prisma } from '../../../generated/prisma/client.js';
import type { Ies } from '../ies.types.js';
import { buildIesSchemaName } from '../rules/ies-schema-name.js';
import { IesDao, type IesFilter, type NewIes } from './ies.dao.js';

const duplicateTaxId = (taxId?: string) =>
  `An IES with tax id "${taxId}" is already registered.`;

/** IES records stored in PostgreSQL. */
@Injectable()
export class PrismaIesDao extends IesDao {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async create(data: NewIes, tx?: Transaction): Promise<Ies> {
    const row = await conflictOnDuplicate(
      transactionClient(this.prisma, tx).ies.create({
        data: {
          ...data,
          taxId: data.taxId.toUpperCase(),
          schemaName: buildIesSchemaName(
            data.name,
            randomBytes(3).toString('hex'),
          ),
          contactInfo: data.contactInfo ?? Prisma.DbNull,
        },
      }),
      duplicateTaxId(data.taxId),
    );
    return toIes(row);
  }

  async findById(id: string, tx?: Transaction): Promise<Ies | null> {
    const row = await transactionClient(this.prisma, tx).ies.findUnique({
      where: { id },
    });
    return row ? toIes(row) : null;
  }

  async findByNit(taxId: string, tx?: Transaction): Promise<Ies | null> {
    const row = await transactionClient(this.prisma, tx).ies.findFirst({
      where: { taxId: { equals: taxId, mode: 'insensitive' } },
    });
    return row ? toIes(row) : null;
  }

  async findAll(
    { id, status, search }: IesFilter,
    { page, limit }: PaginationQueryDto,
  ): Promise<PageRows<Ies>> {
    const where: Prisma.IesWhereInput = {
      id,
      status,
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { taxId: { contains: search, mode: 'insensitive' } },
        ],
      }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.ies.findMany({
        where,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.ies.count({ where }),
    ]);
    return { data: rows.map(toIes), total };
  }

  async update(
    id: string,
    changes: Partial<NewIes>,
    tx?: Transaction,
  ): Promise<Ies> {
    const { contactInfo, taxId, ...rest } = changes;
    const row = await conflictOnDuplicate(
      transactionClient(this.prisma, tx).ies.update({
        where: { id },
        data: {
          ...rest,
          ...(taxId !== undefined && { taxId: taxId.toUpperCase() }),
          ...(contactInfo !== undefined && {
            contactInfo: contactInfo ?? Prisma.DbNull,
          }),
        },
      }),
      duplicateTaxId(taxId),
    );
    return toIes(row);
  }
}

/** Maps a database row to the public IES entity. */
export function toIes(row: Prisma.IesGetPayload<object>): Ies {
  return {
    id: row.id,
    name: row.name,
    taxId: row.taxId,
    contactInfo:
      row.contactInfo === null ? null : (row.contactInfo as Ies['contactInfo']),
    status: IesStatus[row.status],
    delegatesGradingModel: row.delegatesGradingModel,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
