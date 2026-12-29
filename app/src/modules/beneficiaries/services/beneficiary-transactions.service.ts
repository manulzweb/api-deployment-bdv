import { Injectable } from '@nestjs/common';
import { TenantTransactionRunner } from '../../../common/ports/tenant-transaction-runner.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { IesSchemaNotFoundError } from '../../../database/tenant-prisma.service.js';
import { IesNotReadyException } from '../beneficiary.errors.js';

/** Runs the writes of an IES, translating a missing schema for the client. */
@Injectable()
export class BeneficiaryTransactions {
  constructor(private readonly transactions: TenantTransactionRunner) {}

  /** An IES without a tenant schema cannot register beneficiaries yet. */
  async runInIes<T>(
    iesId: string,
    work: (tx: Transaction) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.transactions.run(iesId, work);
    } catch (error) {
      if (
        error instanceof IesSchemaNotFoundError &&
        error.problem === 'has no schema yet'
      ) {
        throw new IesNotReadyException(iesId);
      }
      throw error;
    }
  }
}
