import {
  AuditLogger,
  type AuditEntry,
} from '../../src/common/audit/audit-logger.js';
import { EventPublisher } from '../../src/common/events/event-publisher.js';
import {
  TransactionRunner,
  type Transaction,
} from '../../src/common/persistence/transaction-runner.js';

/** Runner that hands out a recognizable transaction. */
export class FakeTransactionRunner extends TransactionRunner {
  readonly tx: Transaction = { name: 'fake-tx' };

  run<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
    return work(this.tx);
  }
}

export class RecordingAuditLogger extends AuditLogger {
  readonly entries: AuditEntry[] = [];
  readonly transactions: Transaction[] = [];

  async record(entry: AuditEntry, tx: Transaction): Promise<void> {
    this.entries.push(entry);
    this.transactions.push(tx);
  }
}

export class RecordingEventPublisher extends EventPublisher {
  readonly events: Array<{ name: string; payload: object }> = [];

  async publish(name: string, payload: object): Promise<void> {
    this.events.push({ name, payload });
  }
}
