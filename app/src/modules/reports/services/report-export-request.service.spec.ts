import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { ReportType } from '../../../common/enums/index.js';
import {
  InMemoryReportDataDao,
  InMemoryReportExportDao,
} from '../../../../test/support/report-export-fakes.js';
import { RecordingJobQueue } from '../../../../test/support/recording-ports.js';
import {
  adminUser,
  operatorOf,
  studentOf,
} from '../../../../test/support/users.js';
import { ReportExportRequestService } from './report-export-request.service.js';

describe('ReportExportRequestService', () => {
  let exports: InMemoryReportExportDao;
  let data: InMemoryReportDataDao;
  let queue: RecordingJobQueue;
  let service: ReportExportRequestService;

  beforeEach(() => {
    exports = new InMemoryReportExportDao();
    data = new InMemoryReportDataDao();
    queue = new RecordingJobQueue();
    service = new ReportExportRequestService(exports, data, queue);
  });

  it('queues a pending export with the filters of a global user', async () => {
    const created = await service.create(
      { reportType: ReportType.GRADES, periodId: 'p1' },
      adminUser,
    );

    expect(created.status).toBe('PENDING');
    expect(queue.jobs).toEqual([
      {
        name: 'report-generation',
        id: created.id,
        data: { exportId: created.id },
      },
    ]);
    expect(created.filters).toEqual({
      reportType: ReportType.GRADES,
      periodId: 'p1',
    });
  });

  it('forces the IES of an operator who sends none', async () => {
    const created = await service.create(
      { reportType: ReportType.COMPLIANCE },
      operatorOf('ies-a'),
    );

    expect(created.filters.iesId).toBe('ies-a');
  });

  it('responds 404 when an operator asks for another IES', async () => {
    await expect(
      service.create(
        { reportType: ReportType.COMPLIANCE, iesId: 'ies-b' },
        operatorOf('ies-a'),
      ),
    ).rejects.toThrow(NotFoundException);
    expect(exports.rows.size).toBe(0);
    expect(queue.jobs).toEqual([]);
  });

  it('responds 404 when a filter names something that does not exist', async () => {
    data.missing = true;

    await expect(
      service.create(
        { reportType: ReportType.RISK, periodId: 'nope' },
        adminUser,
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it('responds 409 while the user has another export pending', async () => {
    await service.create({ reportType: ReportType.RISK }, adminUser);

    await expect(
      service.create({ reportType: ReportType.GRADES }, adminUser),
    ).rejects.toThrow(ConflictException);
  });

  it('refuses a student', async () => {
    await expect(
      service.create({ reportType: ReportType.GRADES }, studentOf('ies-a')),
    ).rejects.toThrow(ForbiddenException);
  });
});
