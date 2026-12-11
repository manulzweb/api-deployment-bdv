/** Opaque transaction handle that services pass on to repositories. */
export type Transaction = unknown;

/** Runs a unit of work atomically. */
export abstract class TransactionRunner {
  abstract run<T>(work: (tx: Transaction) => Promise<T>): Promise<T>;
}
