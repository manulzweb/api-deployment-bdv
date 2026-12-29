import { Injectable, Logger } from '@nestjs/common';
import { REPORT_MAX_ROWS } from '../../../config/report-exports.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import { ReportFileStorage } from '../../../common/ports/report-file-storage.js';
import { describeError } from '../../../common/utils/error-details.js';
import { ReportDataDao } from '../dao/report-data.dao.js';
import { ReportExportDao } from '../dao/report-export.dao.js';
import { reportWorkbook } from '../mapper/report-workbook.js';
import {
  REPORT_EXPORT_AUDIT_ENTITY,
  type ReportExportLease,
  type ReportRequester,
} from '../reports.types.js';
import { canStillReceiveExport } from '../rules/requester-access.js';

/** The requester lost access between the request and the generation. */
export class ReportAccessChangedError extends Error {
  constructor() {
    super('Report access changed.');
  }
}

/** An IES of the report is being migrated, or its migration failed. */
export class ReportDataUnavailableError extends Error {
  constructor(iesNames: string[]) {
    super(`IES_DATA_UNAVAILABLE: ${iesNames.join(', ')}`);
  }
}

/** The report holds more rows than one export may; narrowing it is the fix. */
export class ReportTooLargeError extends Error {
  constructor() {
    super(`Report exceeds ${REPORT_MAX_ROWS} rows.`);
  }
}

/** Another worker took the export while this one was writing it. */
export class ReportLeaseLostError extends Error {
  constructor() {
    super('Report lease expired.');
  }
}

/**
 * Generates one export: checks the requester again, writes every row in the
 * workbook, writes the file to the private storage, marks the export READY
 * and records it in the audit log, all in one read transaction (CA-1, CA-4 and
 * CA-5 of BDV-020). The file goes first and is deleted if the status or the
 * audit entry cannot be saved, so a READY export always has its file.
 */
@Injectable()
export class ReportExportRunner {
  private readonly logger = new Logger(ReportExportRunner.name);

  constructor(
    private readonly exports: ReportExportDao,
    private readonly data: ReportDataDao,
    private readonly audit: AuditLogger,
    private readonly files: ReportFileStorage,
  ) {}

  /** Returns the requester, to tell them the file is ready. */
  run(lease: ReportExportLease): Promise<ReportRequester> {
    return this.data.runInSnapshot(async (tx) => {
      const requester = await this.exports.findRequester(lease.ownerId, tx);
      if (!canStillReceiveExport(requester, lease)) {
        throw new ReportAccessChangedError();
      }

      const filterNames = await this.data.filterNames(lease.filters, tx);
      // Retried later: a report without an IES would pass as complete.
      if (filterNames.missingIes.length) {
        throw new ReportDataUnavailableError(filterNames.missingIes);
      }
      const book = reportWorkbook({
        filters: lease.filters,
        filterNames,
        requester: requester.name,
        generatedAt: new Date(),
      });
      let added = 0;
      await this.data.readRows(lease.filters, tx, (rows) => {
        added += rows.length;
        if (added > REPORT_MAX_ROWS) throw new ReportTooLargeError();
        for (const row of rows) book.add(row);
      });
      const { rowCount: count, bytes } = book.finish();

      await this.files.write(lease.id, bytes);
      try {
        const stored = await this.exports.markReady(lease, count, tx);
        if (!stored) throw new ReportLeaseLostError();
        await this.audit.record(
          {
            userId: lease.ownerId,
            action: 'REPORT_EXPORT',
            entity: REPORT_EXPORT_AUDIT_ENTITY,
            entityId: lease.id,
            iesId: lease.filters.iesId,
            newValue: { filters: lease.filters, count },
          },
          tx,
        );
      } catch (error) {
        // With the lease lost, the file is the one of the worker that holds it.
        if (!(error instanceof ReportLeaseLostError)) {
          await this.discard(lease.id);
        }
        throw error;
      }
      return requester;
    });
  }

  /** Deletes the file of an export that did not become READY. */
  private async discard(exportId: string): Promise<void> {
    try {
      await this.files.remove(exportId);
    } catch (error) {
      // The sweep of orphan files deletes it later.
      this.logger.warn(
        `Report ${exportId} orphan file not deleted: ${describeError(error)}`,
      );
    }
  }
}
