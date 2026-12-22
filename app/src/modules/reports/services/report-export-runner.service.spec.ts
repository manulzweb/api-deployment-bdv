import { beforeEach, describe, expect, it } from 'vitest';
import { ReportType, Role } from '../../../common/enums/index.js';
import {
  InMemoryReportDataDao,
  InMemoryReportExportDao,
  RecordingAuditLogger,
  requesterOf,
} from '../../../../test/support/report-export-fakes.js';
import { REPORT_MAX_ROWS } from '../../../config/report-exports.js';
import { REPORT_COLUMNS } from '../mapper/report-columns.js';
import type { ReportExportLease } from '../reports.types.js';
import {
  ReportAccessChangedError,
  ReportExportRunner,
  ReportLeaseLostError,
  ReportTooLargeError,
} from './report-export-runner.service.js';

const OWNER = { id: 'user-1', role: Role.IES_OPERATOR, iesId: 'ies-a' };
const COLUMNS = REPORT_COLUMNS[ReportType.GRADES].length;

describe('ReportExportRunner', () => {
  let exports: InMemoryReportExportDao;
  let data: InMemoryReportDataDao;
  let audit: RecordingAuditLogger;
  let runner: ReportExportRunner;

  beforeEach(() => {
    exports = new InMemoryReportExportDao();
    data = new InMemoryReportDataDao();
    audit = new RecordingAuditLogger();
    runner = new ReportExportRunner(exports, data, audit);
    exports.requesters.set(OWNER.id, requesterOf(Role.IES_OPERATOR, 'ies-a'));
  });

  async function claimed(): Promise<ReportExportLease> {
    await exports.create(OWNER, {
      reportType: ReportType.GRADES,
      iesId: 'ies-a',
    });
    const lease = await exports.claimNext();
    if (!lease) throw new Error('Nothing to claim.');
    return lease;
  }

  it('writes every row, stores the file and records the export', async () => {
    data.rows = [
      ['Ana', ...Array<null>(COLUMNS - 1).fill(null)],
      ['Luis', ...Array<null>(COLUMNS - 1).fill(null)],
    ];
    const lease = await claimed();

    const requester = await runner.run(lease);

    const stored = exports.rows.get(lease.id);
    expect(requester.email).toBe('ana@example.com');
    expect(stored?.status).toBe('READY');
    expect(stored?.rowCount).toBe(2);
    expect(stored?.bytes?.length).toBeGreaterThan(0);
    expect(audit.entries).toEqual([
      expect.objectContaining({
        userId: OWNER.id,
        action: 'REPORT_EXPORT',
        entity: 'report_export',
        entityId: lease.id,
        iesId: 'ies-a',
        newValue: { filters: lease.filters, count: 2 },
      }),
    ]);
  });

  it('records the row count, never the rows, in the audit log', async () => {
    data.rows = [['Secret name', ...Array<null>(COLUMNS - 1).fill(null)]];

    await runner.run(await claimed());

    expect(JSON.stringify(audit.entries)).not.toContain('Secret name');
  });

  it('stops when the requester lost access', async () => {
    exports.requesters.set(OWNER.id, requesterOf(Role.IES_OPERATOR, 'ies-b'));
    const lease = await claimed();

    await expect(runner.run(lease)).rejects.toThrow(ReportAccessChangedError);
    expect(audit.entries).toHaveLength(0);
  });

  it('refuses a report with more rows than the limit, storing and auditing nothing', async () => {
    const row = ['Ana', ...Array<null>(COLUMNS - 1).fill(null)];
    data.rows = Array.from({ length: REPORT_MAX_ROWS + 1 }, () => row);
    const lease = await claimed();

    await expect(runner.run(lease)).rejects.toThrow(ReportTooLargeError);
    expect(exports.rows.get(lease.id)?.bytes).toBeNull();
    expect(audit.entries).toHaveLength(0);
  });

  it('stops when another worker took the export', async () => {
    const lease = await claimed();

    await expect(
      runner.run({ ...lease, leaseId: 'someone-else' }),
    ).rejects.toThrow(ReportLeaseLostError);
    expect(audit.entries).toHaveLength(0);
  });

  it('reads the data and writes the result in one snapshot', async () => {
    await runner.run(await claimed());

    expect(data.snapshots).toHaveLength(1);
  });
});
