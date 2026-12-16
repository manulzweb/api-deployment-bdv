import { Injectable } from '@nestjs/common';
import {
  TransactionRunner,
  type Transaction,
} from '../common/ports/transaction-runner.js';
import { PrismaService } from './prisma.service.js';

/** Runs the work in a Prisma interactive transaction: it rolls back on error. */
@Injectable()
export class PrismaTransactionRunner extends TransactionRunner {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  run<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.prisma.$transaction((tx) => work(tx));
  }
}
