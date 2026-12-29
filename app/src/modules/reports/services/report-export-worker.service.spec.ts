import type { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReportType, Role, UserStatus } from '../../../common/enums/index.js';
import { PermanentJobError } from '../../../common/ports/job-queue.js';
import { REPORT_MAX_ATTEMPTS } from '../../../config/report-exports.js';
import {
  InMemoryReportDataDao,
  InMemoryReportExportDao,
  InMemoryReportFileStorage,
  RecordingAuditLogger,
  requesterOf,
} from '../../../../test/fakes/report-export-fakes.js';
import { RecordingJobQueue } from '../../../../test/fakes/recording-ports.js';
import type { MailService } from '../../mail/mail.service.js';
import {
  ReportExportRunner,
  ReportTooLargeError,
  ReportDataUnavailableError,
} from './report-export-runner.service.js';
import { ReportExportWorker } from './report-export-worker.service.js';

const OWNER = { id: 'user-1', role: Role.ADMIN, iesId: null };

describe('ReportExportWorker', () => {
  let exports: InMemoryReportExportDao;
  let data: InMemoryReportDataDao;
  let files: InMemoryReportFileStorage;
  let sendReportReadyEmail: ReturnType<typeof vi.fn>;
  let sendReportFailedEmail: ReturnType<typeof vi.fn>;
  let jobs: RecordingJobQueue;
  let worker: ReportExportWorker;

  beforeEach(() => {
    exports = new InMemoryReportExportDao();
    exports.requesters.set(OWNER.id, requesterOf(Role.ADMIN));
    data = new InMemoryReportDataDao();
    files = new InMemoryReportFileStorage();
    const runner = new ReportExportRunner(
      exports,
      data,
      new RecordingAuditLogger(),
      files,
    );
    sendReportReadyEmail = vi.fn().mockResolvedValue(undefined);
    sendReportFailedEmail = vi.fn().mockResolvedValue(undefined);
    const mail = {
      sendReportReadyEmail,
      sendReportFailedEmail,
    } as unknown as MailService;
    const config = {
      get: (_key: string, fallback: string) => fallback,
    } as unknown as ConfigService;
    jobs = new RecordingJobQueue();
    worker = new ReportExportWorker(exports, runner, mail, config, files, jobs);
  });

  async function queue() {
    const created = await exports.create(OWNER, {
      reportType: ReportType.COMPLIANCE,
    });
    if (!created) throw new Error('Export not created.');
    return created;
  }

  it('expires old files even when nothing is pending', async () => {
    await worker.maintain();

    expect(exports.expireCalls).toBe(1);
    expect(sendReportReadyEmail).not.toHaveBeenCalled();
  });

  it('deletes from disk the files of the exports that expired', async () => {
    const created = await queue();
    await worker.generate(created.id);
    expect(files.files.has(created.id)).toBe(true);
    exports.expiring = [created.id];

    await worker.maintain();

    expect(files.files.has(created.id)).toBe(false);
    expect(exports.rows.get(created.id)?.status).toBe('EXPIRED');
  });

  it('keeps working when an expired file cannot be deleted', async () => {
    files.failRemove = true;
    exports.expiring = ['export-9'];
    const created = await queue();

    await expect(worker.maintain()).resolves.toBeUndefined();
    expect(jobs.jobs.map(({ id }) => id)).toEqual([created.id]);
  });

  it('sweeps the old files no READY export claims and keeps the rest', async () => {
    const created = await queue();
    await worker.generate(created.id);
    await worker.maintain();
    // The first pass already swept; the next sweep is two hours later.
    const later = Date.now() + 2 * 60 * 60_000;
    const content = new Uint8Array([1]);
    files.files.set('orphan-old', { content, modifiedAt: new Date(0) });
    files.files.set('orphan-new', { content, modifiedAt: new Date(later) });
    files.files.set(created.id, { content, modifiedAt: new Date(0) });
    vi.useFakeTimers({ now: later, toFake: ['Date'] });
    try {
      await worker.maintain();
    } finally {
      vi.useRealTimers();
    }

    expect([...files.files.keys()].sort()).toEqual(
      [created.id, 'orphan-new'].sort(),
    );
  });

  it('generates the export and emails a link to its screen in the frontend', async () => {
    const created = await queue();

    await worker.generate(created.id);

    expect(exports.rows.get(created.id)?.status).toBe('READY');
    expect(sendReportReadyEmail).toHaveBeenCalledWith(
      'ana@example.com',
      'Ana Pérez',
      `http://localhost:5173/reports/exports/${created.id}`,
    );
  });

  it('fails without retrying nor emailing when the requester lost access', async () => {
    exports.requesters.set(OWNER.id, {
      ...requesterOf(Role.ADMIN),
      status: UserStatus.INACTIVE,
    });
    const created = await queue();

    await expect(worker.generate(created.id)).rejects.toThrow(
      PermanentJobError,
    );

    expect(exports.rows.get(created.id)?.status).toBe('FAILED');
    expect(exports.released).toEqual([]);
    expect(sendReportReadyEmail).not.toHaveBeenCalled();
    expect(sendReportFailedEmail).not.toHaveBeenCalled();
  });

  it('leaves a transient failure pending for the queue to try again', async () => {
    data.readRows = () => Promise.reject(new Error('Connection reset'));
    const created = await queue();

    const failure = worker.generate(created.id);

    await expect(failure).rejects.toThrow('Connection reset');
    await expect(failure).rejects.not.toBeInstanceOf(PermanentJobError);
    expect(exports.released).toEqual([created.id]);
    expect(exports.rows.get(created.id)?.status).toBe('PENDING');
  });

  it('keeps waiting while an IES of the report is unavailable', async () => {
    data.readRows = () =>
      Promise.reject(new ReportDataUnavailableError(['Norte']));
    const created = await queue();
    const now = created.createdAt.getTime() + 60_000;
    vi.useFakeTimers({ now, toFake: ['Date'] });

    await expect(worker.generate(created.id)).resolves.toBeUndefined();
    vi.useRealTimers();

    expect(exports.released).toEqual([created.id]);
    expect(exports.rows.get(created.id)?.status).toBe('PENDING');
    expect(exports.rows.get(created.id)?.attempts).toBe(0);
    expect(sendReportFailedEmail).not.toHaveBeenCalled();
  });

  it('gives up on an unavailable IES after an hour', async () => {
    data.readRows = () =>
      Promise.reject(new ReportDataUnavailableError(['Norte']));
    const created = await queue();
    const now = created.createdAt.getTime() + 61 * 60_000;
    vi.useFakeTimers({ now, toFake: ['Date'] });

    await expect(worker.generate(created.id)).rejects.toBeInstanceOf(
      PermanentJobError,
    );

    vi.useRealTimers();
    expect(exports.rows.get(created.id)?.status).toBe('FAILED');
    expect(sendReportFailedEmail).toHaveBeenCalledTimes(1);
  });

  it('does nothing with an export that another worker took', async () => {
    const created = await queue();
    await exports.claim(created.id);

    await worker.generate(created.id);

    expect(files.files.size).toBe(0);
    expect(sendReportReadyEmail).not.toHaveBeenCalled();
  });

  it('fails and tells the requester when the attempts are used', async () => {
    data.readRows = () => Promise.reject(new Error('Connection reset'));
    const created = await queue();

    for (let i = 0; i < REPORT_MAX_ATTEMPTS; i++) {
      await expect(worker.generate(created.id)).rejects.toThrow();
    }

    expect(exports.rows.get(created.id)?.status).toBe('FAILED');
    expect(sendReportFailedEmail).toHaveBeenCalledWith(
      'ana@example.com',
      'Ana Pérez',
      `http://localhost:5173/reports/exports/${created.id}`,
    );
  });

  it('fails at once and tells the requester when the report is too large', async () => {
    data.readRows = () => Promise.reject(new ReportTooLargeError());
    const created = await queue();

    await expect(worker.generate(created.id)).rejects.toThrow(
      PermanentJobError,
    );

    expect(exports.rows.get(created.id)?.status).toBe('FAILED');
    expect(exports.released).toEqual([]);
    expect(sendReportFailedEmail).toHaveBeenCalledOnce();
  });

  it('tells the requester of an export abandoned by crashed workers', async () => {
    const created = await queue();
    const lease = await exports.claim(created.id);
    if (!lease) throw new Error('Nothing to claim.');
    exports.abandoned = [lease];

    await worker.maintain();

    expect(sendReportFailedEmail).toHaveBeenCalledWith(
      'ana@example.com',
      'Ana Pérez',
      `http://localhost:5173/reports/exports/${created.id}`,
    );
  });

  it('keeps a ready export when the email cannot be sent', async () => {
    sendReportReadyEmail.mockRejectedValue(new Error('SMTP down'));
    const created = await queue();

    await expect(worker.generate(created.id)).resolves.toBeUndefined();
    expect(exports.rows.get(created.id)?.status).toBe('READY');
  });
});
