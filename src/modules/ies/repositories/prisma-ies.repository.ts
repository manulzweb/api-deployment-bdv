import { Injectable } from '@nestjs/common';
import type { IesStatus } from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { transactionClient } from '../../../database/transaction-client.js';
import { conflictOnDuplicate } from '../../../database/unique-conflict.js';
import {
  Prisma,
  type Ies as IesRow,
} from '../../../generated/prisma/client.js';
import type { Ies } from '../ies.types.js';
import {
  IesRepository,
  type IesFilter,
  type NewIes,
} from './ies.repository.js';

/** IES stored in the `ies` table. */
@Injectable()
export class PrismaIesRepository extends IesRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async create(data: NewIes, tx?: Transaction): Promise<Ies> {
    const row = await conflictOnDuplicate(
      transactionClient(this.prisma, tx).ies.create({
        data: { ...data, contactInfo: toJsonColumn(data.contactInfo) },
      }),
      duplicateTaxId(data.taxId),
    );
    return toIes(row);
  }

  async findById(id: string, tx?: Transaction): Promise<Ies | null> {
    const row = await transactionClient(this.prisma, tx).ies.findUnique({
      where: { id },
    });
    return row && toIes(row);
  }

  async findByNit(taxId: string, tx?: Transaction): Promise<Ies | null> {
    const row = await transactionClient(this.prisma, tx).ies.findFirst({
      where: { taxId: { equals: taxId, mode: 'insensitive' } },
    });
    return row && toIes(row);
  }

  async findAll({ id, status, search }: IesFilter): Promise<Ies[]> {
    const rows = await this.prisma.ies.findMany({
      where: {
        id,
        status,
        ...(search && {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { taxId: { contains: search, mode: 'insensitive' } },
          ],
        }),
      },
      orderBy: { name: 'asc' },
    });
    return rows.map(toIes);
  }

  async update(
    id: string,
    { contactInfo, ...changes }: Partial<NewIes>,
    tx?: Transaction,
  ): Promise<Ies> {
    const row = await conflictOnDuplicate(
      transactionClient(this.prisma, tx).ies.update({
        where: { id },
        data: {
          ...changes,
          ...(contactInfo !== undefined && {
            contactInfo: toJsonColumn(contactInfo),
          }),
        },
      }),
      duplicateTaxId(changes.taxId),
    );
    return toIes(row);
  }
}

function duplicateTaxId(taxId?: string): string {
  return `An IES with tax id "${taxId}" is already registered.`;
}

function toJsonColumn(
  value: Ies['contactInfo'],
): Prisma.InputJsonValue | typeof Prisma.DbNull {
  return value ?? Prisma.DbNull;
}

function toIes(row: IesRow): Ies {
  return {
    ...row,
    contactInfo: row.contactInfo as Ies['contactInfo'],
    status: row.status as IesStatus,
  };
}
