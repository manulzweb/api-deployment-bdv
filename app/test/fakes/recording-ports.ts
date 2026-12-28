import { JobQueue, type QueuedJob } from '../../src/common/ports/job-queue.js';
import { Readable } from 'node:stream';
import {
  FileStorage,
  IesFolders,
  StoredFileNotFoundError,
  storedPath,
  type StoredFileRef,
} from '../../src/common/ports/file-storage.js';
import {
  AuditLogger,
  type AuditEntry,
} from '../../src/common/ports/audit-logger.js';
import {
  AuditLogWriter,
  type AuditRecordInput,
} from '../../src/common/ports/audit-log-writer.js';
import { EventPublisher } from '../../src/common/ports/event-publisher.js';
import { TenantTransactionRunner } from '../../src/common/ports/tenant-transaction-runner.js';
import {
  TransactionRunner,
  type Transaction,
} from '../../src/common/ports/transaction-runner.js';

export class MemoryFileStorage extends FileStorage implements IesFolders {
  readonly folders = new Set<string>();
  readonly files = new Map<string, Buffer>();
  failWritesWith: Error | null = null;
  async create(folder: string) {
    this.folders.add(folder);
  }
  async hasFiles(folder: string) {
    return [...this.files.keys()].some((key) => key.startsWith(`${folder}/`));
  }
  async write(file: StoredFileRef, content: Buffer) {
    if (this.failWritesWith) throw this.failWritesWith;
    const key = storedPath(file);
    if (this.files.has(key)) throw new Error('The file already exists.');
    this.folders.add(file.folder);
    this.files.set(key, content);
  }
  async open(file: StoredFileRef) {
    const content = this.files.get(storedPath(file));
    if (!content) throw new StoredFileNotFoundError(file);
    return Readable.from([content]);
  }
  async remove(file: StoredFileRef) {
    this.files.delete(storedPath(file));
  }
}

/** Runner that hands out a recognizable transaction. */
export class FakeTransactionRunner extends TransactionRunner {
  readonly tx: Transaction = { name: 'fake-tx' };

  run<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
    return work(this.tx);
  }
}

/** Tenant runner with the same recognizable transaction, for unit and e2e. */
export class FakeTenantTransactionRunner extends TenantTransactionRunner {
  readonly tx: Transaction = { name: 'fake-tenant-tx' };
  readonly iesIds: string[] = [];
  failWith: Error | null = null;

  run<T>(iesId: string, work: (tx: Transaction) => Promise<T>): Promise<T> {
    this.iesIds.push(iesId);
    if (this.failWith) return Promise.reject(this.failWith);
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

/** Keeps the jobs it receives instead of queueing them. */
export class RecordingJobQueue extends JobQueue {
  readonly jobs: QueuedJob[] = [];

  async add(jobs: QueuedJob[]) {
    this.jobs.push(...jobs);
  }
}
