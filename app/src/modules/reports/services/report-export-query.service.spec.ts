import { ConflictException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { ReportType } from '../../../common/enums/index.js';
import { InMemoryReportExportDao } from '../../../../test/support/report-export-fakes.js';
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
  let service: ReportExportQueryService;

  beforeEach(() => {
    exports = new InMemoryReportExportDao();
    service = new ReportExportQueryService(exports);
  });

  async function exportOf(user: typeof adminUser, iesId?: string) {
    const created = await exports.create(ownerOf(user), {
      reportType: ReportType.GRADES,
      iesId,
    });
    if (!created) throw new Error('Export not created.');
    return created;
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
    exports.completeWith(created.id, new Uint8Array([1, 2, 3]));

    const download = await service.download(created.id, adminUser);

    expect(download.bytes).toEqual(new Uint8Array([1, 2, 3]));
    expect(download.export.id).toBe(created.id);
  });
});
