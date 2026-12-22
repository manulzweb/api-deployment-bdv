import { Injectable } from '@nestjs/common';
import { REPORT_MAX_ROWS } from '../../../config/report-exports.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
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
 * workbook, stores the file and records the export in the audit log, all in
 * one read transaction (CA-1, CA-4 and CA-5 of BDV-020).
 */
@Injectable()
export class ReportExportRunner {
  constructor(
    private readonly exports: ReportExportDao,
    private readonly data: ReportDataDao,
    private readonly audit: AuditLogger,
  ) {}

  /** Returns the requester, to tell them the file is ready. */
  run(lease: ReportExportLease): Promise<ReportRequester> {
    return this.data.runInSnapshot(async (tx) => {
      const requester = await this.exports.findRequester(lease.ownerId, tx);
      if (!canStillReceiveExport(requester, lease)) {
        throw new ReportAccessChangedError();
      }

      const book = reportWorkbook({
        filters: lease.filters,
        filterNames: await this.data.filterNames(lease.filters, tx),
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

      const stored = await this.exports.markReady(
        lease,
        { rowCount: count, bytes },
        tx,
      );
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
      return requester;
    });
  }
}
