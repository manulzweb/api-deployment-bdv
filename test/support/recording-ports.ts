import {
  AuditLogger,
  type AuditEntry,
} from '../../src/common/ports/audit-logger.js';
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

/** Audit log writer that keeps the rows and the transaction of each one. */
export class RecordingAuditLogWriter extends AuditLogWriter {
  readonly records: AuditRecordInput[] = [];
  readonly transactions: Transaction[] = [];

  async record(input: AuditRecordInput, tx?: Transaction): Promise<void> {
    this.records.push(input);
    this.transactions.push(tx);
  }
}
