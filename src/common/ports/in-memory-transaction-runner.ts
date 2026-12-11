import { Injectable } from '@nestjs/common';
import { TransactionRunner, type Transaction } from './transaction-runner.js';

/** Interim runner until the modules persist through Prisma. It cannot roll back. */
@Injectable()
export class InMemoryTransactionRunner extends TransactionRunner {
  run<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
    return work(undefined);
  }
}
