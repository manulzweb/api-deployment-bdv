import { createHash } from 'node:crypto';
import { buffer } from 'node:stream/consumers';
import {
  ConflictException,
  GoneException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { ReportExportStatus, ReportType } from '../../../common/enums/index.js';
import {
  InMemoryReportExportDao,
  InMemoryReportFileStorage,
  RecordingAuditLogger,
} from '../../../../test/support/report-export-fakes.js';
import { FakeTransactionRunner } from '../../../../test/support/recording-ports.js';
import {
  adminUser,
  operatorOf,
  supervisorUser,
} from '../../../../test/support/users.js';
import { ownerOf } from './report-owner.js';
import { ReportExportQueryService } from './report-export-query.service.js';

const PAGE = { page: 1, limit: 20 };

describe('ReportExportQueryService', () => {
  let exports: InMemoryReportExportDao;
  let audit: RecordingAuditLogger;
  let files: InMemoryReportFileStorage;
  let service: ReportExportQueryService;

  beforeEach(() => {
    exports = new InMemoryReportExportDao();
    audit = new RecordingAuditLogger();
    files = new InMemoryReportFileStorage();
    service = new ReportExportQueryService(
      exports,
      new FakeTransactionRunner(),
      audit,
      files,
    );
  });

  async function exportOf(user: typeof adminUser, iesId?: string) {
    const created = await exports.create(ownerOf(user), {
      reportType: ReportType.GRADES,
      iesId,
    });
    if (!created) throw new Error('Export not created.');
    return created;
  }

  async function readyWith(id: string) {
    exports.completeWith(id);
    await files.write(id, new Uint8Array([1, 2, 3]));
  }

  it('lists only the exports of the signed-in user', async () => {
    await exportOf(adminUser);
    await exportOf(supervisorUser);

    const page = await service.list(PAGE, adminUser);

    expect(page.data).toHaveLength(1);
    expect(page.meta.total).toBe(1);
  });

  it('responds 404 for an export of another user', async () => {
    const other = await exportOf(supervisorUser);

    await expect(service.get(other.id, adminUser)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('responds 404 to an operator for an export of another IES', async () => {
    const operator = operatorOf('ies-a');
    const created = await exportOf(operator, 'ies-a');

    await expect(service.get(created.id, operatorOf('ies-b'))).rejects.toThrow(
      NotFoundException,
    );
  });

  it('responds 409 while the file is not ready', async () => {
    const created = await exportOf(adminUser);

    await expect(service.download(created.id, adminUser)).rejects.toThrow(
      ConflictException,
    );
  });

  it('returns the file of a ready export', async () => {
    const created = await exportOf(adminUser);
    await readyWith(created.id);

    const download = await service.download(created.id, adminUser);

    expect(await buffer(download.stream)).toEqual(Buffer.from([1, 2, 3]));
    expect(download.export.id).toBe(created.id);
  });

  it('records every download with the hash of the file and no content', async () => {
    const created = await exportOf(adminUser);
    await readyWith(created.id);

    await service.download(created.id, adminUser);

    expect(audit.entries).toEqual([
      expect.objectContaining({
        userId: adminUser.id,
        action: 'REPORT_DOWNLOAD',
        entity: 'report_export',
        entityId: created.id,
        newValue: {
          reportType: ReportType.GRADES,
          fileHash: createHash('sha256')
            .update(new Uint8Array([1, 2, 3]))
            .digest('hex'),
        },
      }),
    ]);
  });

  it('does not serve the file when the audit entry cannot be saved', async () => {
    const created = await exportOf(adminUser);
    await readyWith(created.id);
    audit.record = () => Promise.reject(new Error('Audit unavailable'));

    await expect(service.download(created.id, adminUser)).rejects.toThrow(
      'Audit unavailable',
    );
  });

  it('keeps the file until the response is delivered, then deletes it and marks the export DELIVERED', async () => {
    const created = await exportOf(adminUser);
    await readyWith(created.id);

    await service.download(created.id, adminUser);
    expect(files.files.has(created.id)).toBe(true);

    await service.delivered(created.id);

    expect(files.files.has(created.id)).toBe(false);
    expect(exports.rows.get(created.id)?.status).toBe(
      ReportExportStatus.DELIVERED,
    );
  });

  it('responds 410 to a second download of a delivered export', async () => {
    const created = await exportOf(adminUser);
    await readyWith(created.id);
    await service.download(created.id, adminUser);
    await service.delivered(created.id);

    await expect(service.download(created.id, adminUser)).rejects.toThrow(
      GoneException,
    );
    expect(audit.entries).toHaveLength(1);
  });

  it('hides a delivered export from another user with 404', async () => {
    const created = await exportOf(adminUser);
    await readyWith(created.id);
    await service.delivered(created.id);

    await expect(service.download(created.id, supervisorUser)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('responds 410 when a ready export lost its file', async () => {
    const created = await exportOf(adminUser);
    exports.completeWith(created.id);

    await expect(service.download(created.id, adminUser)).rejects.toThrow(
      GoneException,
    );
    expect(audit.entries).toHaveLength(0);
  });

  it('does not fail when the file cannot be deleted after delivery', async () => {
    const created = await exportOf(adminUser);
    await readyWith(created.id);
    files.failRemove = true;

    await expect(service.delivered(created.id)).resolves.toBeUndefined();
    expect(files.files.has(created.id)).toBe(true);
  });

  it('records nothing for a download that is refused', async () => {
    const other = await exportOf(supervisorUser);

    await expect(service.download(other.id, adminUser)).rejects.toThrow(
      NotFoundException,
    );
    expect(audit.entries).toHaveLength(0);
  });
});
