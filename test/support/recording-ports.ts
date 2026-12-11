import {
  AuditLogWriter,
  type AuditRecordInput,
} from '../../src/common/ports/audit-log-writer.js';
import { EventPublisher } from '../../src/common/ports/event-publisher.js';
import {
  TransactionRunner,
  type Transaction,
} from '../../src/common/ports/transaction-runner.js';

/** Runner that hands out a recognizable transaction. */
export class FakeTransactionRunner extends TransactionRunner {
  readonly tx: Transaction = { name: 'fake-tx' };

  run<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
    return work(this.tx);
  }
}

export class RecordingAuditLogWriter extends AuditLogWriter {
  readonly entries: AuditRecordInput[] = [];
  readonly transactions: Transaction[] = [];

  async record(entry: AuditRecordInput, tx?: Transaction): Promise<void> {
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
