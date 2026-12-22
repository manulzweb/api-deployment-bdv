import type { Transaction } from '../common/ports/transaction-runner.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from './prisma.service.js';

/** Client of the current transaction, or the default client outside one. */
export function transactionClient(
  prisma: PrismaService,
  tx?: Transaction,
): Prisma.TransactionClient {
  return (tx as Prisma.TransactionClient | undefined) ?? prisma;
}
