import {
  ReportExportStatus,
  UserStatus,
  type Role,
} from '../../src/common/enums/index.js';
import type {
  AuditEntry,
  AuditLogger,
} from '../../src/common/ports/audit-logger.js';
import { Readable } from 'node:stream';
import {
  ReportFileNotFoundError,
  ReportFileStorage,
  type StoredReportFile,
} from '../../src/common/ports/report-file-storage.js';
import type { Transaction } from '../../src/common/ports/transaction-runner.js';
import { ReportDataDao } from '../../src/modules/reports/dao/report-data.dao.js';
import { ReportExportDao } from '../../src/modules/reports/dao/report-export.dao.js';
import type { ReportExportQueryDto } from '../../src/modules/reports/dto/report-export-query.dto.js';
import type {
  ReportExport,
  ReportExportLease,
  ReportExportForDownload,
  ReportFilterNames,
  ReportFilters,
  ReportOwner,
  ReportRequester,
} from '../../src/modules/reports/reports.types.js';

interface StoredExport extends ReportExport {
  owner: ReportOwner;
  leaseId: string | null;
  attempts: number;
}

const ACTIVE = new Set([
  ReportExportStatus.PENDING,
  ReportExportStatus.RUNNING,
]);

/** In-memory exports with the same ownership rules as the Prisma DAO. */
export class InMemoryReportExportDao extends ReportExportDao {
  readonly rows = new Map<string, StoredExport>();
  readonly requesters = new Map<string, ReportRequester>();
  readonly failed: string[] = [];
  readonly released: string[] = [];
  /** What `failAbandoned` returns on its next call. */
  abandoned: ReportExportLease[] = [];
  expireCalls = 0;
  /** What `expireOldFiles` returns on its next call. */
  expiring: string[] = [];
  private nextId = 1;

  async create(owner: ReportOwner, filters: ReportFilters) {
    const busy = [...this.rows.values()].some(
      (row) => row.owner.id === owner.id && ACTIVE.has(row.status),
    );
    if (busy) return null;
    const row: StoredExport = {
      id: `export-${this.nextId++}`,
      status: ReportExportStatus.PENDING,
      filters,
      rowCount: null,
      createdAt: new Date('2026-12-18T15:00:00.000Z'),
      finishedAt: null,
      owner,
      leaseId: null,
      attempts: 0,
    };
    this.rows.set(row.id, row);
    return toExport(row);
  }

  async list(owner: ReportOwner, query: ReportExportQueryDto) {
    const data = [...this.rows.values()]
      .filter((row) => owns(row, owner))
      .filter((row) => !query.status || row.status === query.status)
      .map(toExport);
    const start = (query.page - 1) * query.limit;
    return { data: data.slice(start, start + query.limit), total: data.length };
  }

  async findOwned(id: string, owner: ReportOwner) {
    const row = this.rows.get(id);
    return row && owns(row, owner) ? toExport(row) : null;
  }

  async findOwnedForDownload(
    id: string,
    owner: ReportOwner,
  ): Promise<ReportExportForDownload | null> {
    const row = this.rows.get(id);
    if (!row || !owns(row, owner)) return null;
    return {
      export: toExport(row),
      downloadable: row.status === ReportExportStatus.READY,
    };
  }

  async expireOldFiles() {
    this.expireCalls++;
    const expired = this.expiring;
    this.expiring = [];
    for (const id of expired) {
      const row = this.rows.get(id);
      if (row) row.status = ReportExportStatus.EXPIRED;
    }
    return expired;
  }

  async markDelivered(id: string) {
    const row = this.rows.get(id);
    if (row?.status === ReportExportStatus.READY) {
      row.status = ReportExportStatus.DELIVERED;
    }
  }

  async findReadyIds(ids: string[]) {
    return new Set(
      ids.filter(
        (id) => this.rows.get(id)?.status === ReportExportStatus.READY,
      ),
    );
  }

  async findClaimableIds() {
    return [...this.rows.values()]
      .filter(({ status }) => status === ReportExportStatus.PENDING)
      .map(({ id }) => id);
  }

  async claim(id: string): Promise<ReportExportLease | null> {
    const row = this.rows.get(id);
    if (row?.status !== ReportExportStatus.PENDING) return null;
    row.status = ReportExportStatus.RUNNING;
    row.attempts++;
    row.leaseId = `lease-${row.id}-${row.attempts}`;
    return {
      ...toExport(row),
      ownerId: row.owner.id,
      ownerRole: row.owner.role,
      leaseId: row.leaseId,
      attempts: row.attempts,
    };
  }

  async failAbandoned() {
    const abandoned = this.abandoned;
    this.abandoned = [];
    return abandoned;
  }

  async release(
    lease: ReportExportLease,
    { refundAttempt } = { refundAttempt: false },
  ) {
    const row = this.rows.get(lease.id);
    if (row?.leaseId !== lease.leaseId) return;
    row.status = ReportExportStatus.PENDING;
    row.leaseId = null;
    if (refundAttempt) row.attempts--;
    this.released.push(lease.id);
  }

  async markFailed(lease: ReportExportLease) {
    const row = this.rows.get(lease.id);
    if (row?.leaseId !== lease.leaseId) return;
    row.status = ReportExportStatus.FAILED;
    this.failed.push(lease.id);
  }

  async findRequester(userId: string) {
    return this.requesters.get(userId) ?? null;
  }

  async markReady(lease: ReportExportLease, rowCount: number) {
    const row = this.rows.get(lease.id);
    if (row?.leaseId !== lease.leaseId) return false;
    if (row.status !== ReportExportStatus.RUNNING) return false;
    row.status = ReportExportStatus.READY;
    row.rowCount = rowCount;
    row.finishedAt = new Date('2026-12-18T15:05:00.000Z');
    return true;
  }

  /** Marks an export READY, as a finished worker would. */
  completeWith(id: string) {
    const row = this.rows.get(id);
    if (!row) throw new Error(`Unknown export ${id}.`);
    row.status = ReportExportStatus.READY;
    row.finishedAt = new Date('2026-12-18T15:05:00.000Z');
  }
}

/** Report files kept in memory; `failRemove` makes a delete fail. */
export class InMemoryReportFileStorage extends ReportFileStorage {
  readonly files = new Map<string, { content: Uint8Array; modifiedAt: Date }>();
  failRemove = false;
  failWrite = false;

  async write(exportId: string, content: Uint8Array) {
    if (this.failWrite) throw new Error('Disk full');
    this.files.set(exportId, { content, modifiedAt: new Date() });
  }

  async open(exportId: string) {
    const file = this.files.get(exportId);
    if (!file) throw new ReportFileNotFoundError(exportId);
    return Readable.from([Buffer.from(file.content)]);
  }

  async remove(exportId: string) {
    if (this.failRemove) throw new Error('Read-only volume');
    this.files.delete(exportId);
  }

  async list(): Promise<StoredReportFile[]> {
    return [...this.files].map(([exportId, { modifiedAt }]) => ({
      exportId,
      modifiedAt,
    }));
  }
}

/** Report rows kept in memory; `missing` makes a reference unknown. */
export class InMemoryReportDataDao extends ReportDataDao {
  rows: unknown[][] = [];
  missing = false;
  readonly snapshots: Transaction[] = [];

  async referencesExist() {
    return !this.missing;
  }

  async runInSnapshot<T>(work: (tx: Transaction) => Promise<T>) {
    const tx = { snapshot: this.snapshots.length + 1 };
    this.snapshots.push(tx);
    return work(tx);
  }

  names: ReportFilterNames = {
    period: null,
    ies: null,
    program: null,
    beneficiary: null,
    missingIes: [],
  };

  async filterNames() {
    return this.names;
  }

  async readRows(
    _filters: ReportFilters,
    _tx: Transaction,
    onBatch: (rows: unknown[][]) => void,
  ) {
    onBatch(this.rows);
  }
}

/** Keeps the audit entries it receives. */
export class RecordingAuditLogger implements AuditLogger {
  readonly entries: AuditEntry[] = [];

  async record(entry: AuditEntry) {
    this.entries.push(entry);
  }
}

/** An active requester with the given role and IES. */
export function requesterOf(
  role: Role,
  iesId: string | null = null,
): ReportRequester {
  return {
    name: 'Ana Pérez',
    email: 'ana@example.com',
    role,
    status: UserStatus.ACTIVE,
    iesId,
  };
}

function owns(row: StoredExport, owner: ReportOwner): boolean {
  if (row.owner.id !== owner.id || row.owner.role !== owner.role) return false;
  return owner.iesId === null || row.filters.iesId === owner.iesId;
}

function toExport(row: StoredExport): ReportExport {
  return {
    id: row.id,
    status: row.status,
    filters: row.filters,
    rowCount: row.rowCount,
    createdAt: row.createdAt,
    finishedAt: row.finishedAt,
  };
}
