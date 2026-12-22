import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import type { Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { adminUser } from '../../../test/support/users.js';
import { ReportsController } from './reports.controller.js';
import type { ReportExportQueryService } from './services/report-export-query.service.js';

function controllerWith(delivered: ReturnType<typeof vi.fn>) {
  const queries = {
    download: vi.fn().mockResolvedValue({
      export: {
        id: 'export-1',
        createdAt: new Date('2026-12-18T15:00:00.000Z'),
        filters: { reportType: 'GRADES' },
      },
      stream: Readable.from([Buffer.from('xlsx')]),
    }),
    delivered,
  } as unknown as ReportExportQueryService;
  return new ReportsController(
    {} as ConstructorParameters<typeof ReportsController>[0],
    queries,
  );
}

describe('ReportsController file download', () => {
  it('deletes the file only when the response finished', async () => {
    const delivered = vi.fn().mockResolvedValue(undefined);
    const response = new EventEmitter() as unknown as Response;

    await controllerWith(delivered).file('export-1', adminUser, response);
    expect(delivered).not.toHaveBeenCalled();

    response.emit('finish');
    expect(delivered).toHaveBeenCalledWith('export-1');
  });

  it('keeps the file when the connection is cut before the end', async () => {
    const delivered = vi.fn().mockResolvedValue(undefined);
    const response = new EventEmitter() as unknown as Response;

    await controllerWith(delivered).file('export-1', adminUser, response);
    response.emit('close');

    expect(delivered).not.toHaveBeenCalled();
  });
});
