import { Injectable } from '@nestjs/common';
import { TenantTransactionRunner } from '../common/ports/tenant-transaction-runner.js';
import type { Transaction } from '../common/ports/transaction-runner.js';
import { TenantPrismaService } from './tenant-prisma.service.js';

/**
 * Runs the work in a Prisma interactive transaction on the client of the IES
 * schema: it rolls back on error.
 */
@Injectable()
export class PrismaTenantTransactionRunner extends TenantTransactionRunner {
  constructor(private readonly tenants: TenantPrismaService) {
    super();
  }

  async run<T>(
    iesId: string,
    work: (tx: Transaction) => Promise<T>,
  ): Promise<T> {
    const client = await this.tenants.forIes(iesId);
    return client.$transaction((tx) => work(tx));
  }
}
