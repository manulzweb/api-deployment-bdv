import type { Transaction } from './transaction-runner.js';

/**
 * Runs a unit of work atomically in the schema of one IES. The handle it
 * passes on reaches only that schema; tables in public need schema-qualified
 * SQL on the same handle.
 */
export abstract class TenantTransactionRunner {
  abstract run<T>(
    iesId: string,
    work: (tx: Transaction) => Promise<T>,
  ): Promise<T>;
}
