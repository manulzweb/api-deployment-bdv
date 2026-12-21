import type { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReportType, Role } from '../../../common/enums/index.js';
import {
  InMemoryReportDataDao,
  InMemoryReportExportDao,
  RecordingAuditLogger,
  requesterOf,
} from '../../../../test/support/report-export-fakes.js';
import type { MailService } from '../../mail/mail.service.js';
import { ReportExportRunner } from './report-export-runner.service.js';
import { ReportExportWorker } from './report-export-worker.service.js';

const OWNER = { id: 'user-1', role: Role.ADMIN, iesId: null };

describe('ReportExportWorker', () => {
  let exports: InMemoryReportExportDao;
  let sendReportReadyEmail: ReturnType<typeof vi.fn>;
  let worker: ReportExportWorker;

  beforeEach(() => {
    exports = new InMemoryReportExportDao();
    exports.requesters.set(OWNER.id, requesterOf(Role.ADMIN));
    const runner = new ReportExportRunner(
      exports,
      new InMemoryReportDataDao(),
      new RecordingAuditLogger(),
    );
    sendReportReadyEmail = vi.fn().mockResolvedValue(undefined);
    const mail = { sendReportReadyEmail } as unknown as MailService;
    const config = {
      get: (_key: string, fallback: string) => fallback,
    } as unknown as ConfigService;
    worker = new ReportExportWorker(exports, runner, mail, config);
  });

  async function queue() {
    const created = await exports.create(OWNER, {
      reportType: ReportType.COMPLIANCE,
    });
    if (!created) throw new Error('Export not created.');
    return created;
  }

  it('expires old files even when nothing is pending', async () => {
    await worker.drain();

    expect(exports.expireCalls).toBe(1);
    expect(sendReportReadyEmail).not.toHaveBeenCalled();
  });

  it('generates the next export and emails a link to its file', async () => {
    const created = await queue();

    await worker.drain();

    expect(exports.rows.get(created.id)?.status).toBe('READY');
    expect(sendReportReadyEmail).toHaveBeenCalledWith(
      'ana@example.com',
      'Ana Pérez',
      `http://localhost:3000/api/v1/report-exports/${created.id}/file`,
    );
  });

  it('marks the export failed when it cannot be generated', async () => {
    exports.requesters.clear();
    const created = await queue();

    await worker.drain();

    expect(exports.rows.get(created.id)?.status).toBe('FAILED');
    expect(sendReportReadyEmail).not.toHaveBeenCalled();
  });

  it('keeps a ready export when the email cannot be sent', async () => {
    sendReportReadyEmail.mockRejectedValue(new Error('SMTP down'));
    const created = await queue();

    await expect(worker.drain()).resolves.toBeUndefined();
    expect(exports.rows.get(created.id)?.status).toBe('READY');
  });
});
