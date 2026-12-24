import { beforeEach, describe, expect, it } from 'vitest';
import { ReportType, Role } from '../../../common/enums/index.js';
import {
  InMemoryReportDataDao,
  InMemoryReportExportDao,
  InMemoryReportFileStorage,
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
  let files: InMemoryReportFileStorage;
  let runner: ReportExportRunner;

  beforeEach(() => {
    exports = new InMemoryReportExportDao();
    data = new InMemoryReportDataDao();
    audit = new RecordingAuditLogger();
    files = new InMemoryReportFileStorage();
    runner = new ReportExportRunner(exports, data, audit, files);
    exports.requesters.set(OWNER.id, requesterOf(Role.IES_OPERATOR, 'ies-a'));
  });

  async function claimed(): Promise<ReportExportLease> {
    const created = await exports.create(OWNER, {
      reportType: ReportType.GRADES,
      iesId: 'ies-a',
    });
    const lease = created && (await exports.claim(created.id));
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
    expect(files.files.get(lease.id)?.content.length).toBeGreaterThan(0);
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
    expect(files.files.size).toBe(0);
    expect(audit.entries).toHaveLength(0);
  });

  it('stops when another worker took the export', async () => {
    const lease = await claimed();

    await expect(
      runner.run({ ...lease, leaseId: 'someone-else' }),
    ).rejects.toThrow(ReportLeaseLostError);
    expect(audit.entries).toHaveLength(0);
  });

  it('does not mark READY when the file cannot be written', async () => {
    files.failWrite = true;
    const lease = await claimed();

    await expect(runner.run(lease)).rejects.toThrow('Disk full');
    expect(exports.rows.get(lease.id)?.status).toBe('RUNNING');
    expect(audit.entries).toHaveLength(0);
  });

  it('deletes the file when the export cannot be saved as READY', async () => {
    audit.record = () => Promise.reject(new Error('Audit unavailable'));
    const lease = await claimed();

    await expect(runner.run(lease)).rejects.toThrow('Audit unavailable');
    expect(files.files.size).toBe(0);
  });

  it('keeps the file of the other worker when the lease was lost', async () => {
    const lease = await claimed();
    await files.write(lease.id, new Uint8Array([1]));

    await expect(
      runner.run({ ...lease, leaseId: 'someone-else' }),
    ).rejects.toThrow(ReportLeaseLostError);
    expect(files.files.has(lease.id)).toBe(true);
  });

  it('names the file after the export, never after the data', async () => {
    data.rows = [['Ana', ...Array<null>(COLUMNS - 1).fill(null)]];
    const lease = await claimed();

    await runner.run(lease);

    expect([...files.files.keys()]).toEqual([lease.id]);
  });

  it('reads the data and writes the result in one snapshot', async () => {
    await runner.run(await claimed());

    expect(data.snapshots).toHaveLength(1);
  });
});
