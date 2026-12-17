/** Opaque transaction handle that services pass on to the DAOs. */
export type Transaction = unknown;

/** Runs a unit of work atomically. */
export abstract class TransactionRunner {
  abstract run<T>(work: (tx: Transaction) => Promise<T>): Promise<T>;
}
