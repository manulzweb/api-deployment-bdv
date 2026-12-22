import { createHash } from 'node:crypto';
import type { Readable } from 'node:stream';
import {
  ConflictException,
  GoneException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import type { Page } from '../../../common/dto/page.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import {
  ReportFileNotFoundError,
  ReportFileStorage,
} from '../../../common/ports/report-file-storage.js';
import { TransactionRunner } from '../../../common/ports/transaction-runner.js';
import { describeError } from '../../../common/utils/error-details.js';
import { toPage } from '../../../common/utils/to-page.js';
import { ReportExportDao } from '../dao/report-export.dao.js';
import type { ReportExportQueryDto } from '../dto/report-export-query.dto.js';
import { ReportExportStatus } from '../../../common/enums/index.js';
import {
  REPORT_EXPORT_AUDIT_ENTITY,
  type ReportExport,
} from '../reports.types.js';
import { ownerOf } from './report-owner.js';

/** The file of a ready export, to stream, and the export it belongs to. */
export interface ReportDownload {
  export: ReportExport;
  stream: Readable;
}

/** Reads the exports of the signed-in user. Exports of others respond 404. */
@Injectable()
export class ReportExportQueryService {
  private readonly logger = new Logger(ReportExportQueryService.name);

  constructor(
    private readonly exports: ReportExportDao,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogger,
    private readonly files: ReportFileStorage,
  ) {}

  async list(
    query: ReportExportQueryDto,
    user: AuthUser,
  ): Promise<Page<ReportExport>> {
    const { data, total } = await this.exports.list(ownerOf(user), query);
    return toPage(data, total, query);
  }

  async get(id: string, user: AuthUser): Promise<ReportExport> {
    const found = await this.exports.findOwned(id, ownerOf(user));
    if (!found) throw new NotFoundException();
    return found;
  }

  /**
   * The file of a ready export; 409 while pending, after failing or once
   * expired, 410 once it was delivered. The download is recorded in the audit
   * log first: if the entry cannot be saved, the file is not served. The file
   * is deleted only when the response ends, see {@link delivered}.
   */
  async download(id: string, user: AuthUser): Promise<ReportDownload> {
    const found = await this.exports.findOwnedForDownload(id, ownerOf(user));
    if (!found) throw new NotFoundException();
    if (found.export.status === ReportExportStatus.DELIVERED) {
      throw new GoneException('Report already downloaded.');
    }
    if (!found.downloadable) throw new ConflictException('Report unavailable.');
    const fileHash = await this.hashOf(id);
    await this.transactions.run((tx) =>
      this.audit.record(
        {
          userId: user.id,
          action: 'REPORT_DOWNLOAD',
          entity: REPORT_EXPORT_AUDIT_ENTITY,
          entityId: found.export.id,
          iesId: found.export.filters.iesId,
          newValue: { reportType: found.export.filters.reportType, fileHash },
        },
        tx,
      ),
    );
    return { export: found.export, stream: await this.openFile(id) };
  }

  /**
   * Called when the response finished: marks the export DELIVERED and deletes
   * its file. A failure is only logged: the file then expires with its time
   * or is swept as an orphan, and never stops the worker or the response.
   */
  async delivered(id: string): Promise<void> {
    try {
      await this.exports.markDelivered(id);
      await this.files.remove(id);
    } catch (error) {
      this.logger.warn(
        `Report ${id} not cleaned after delivery: ${describeError(error)}`,
      );
    }
  }

  private async hashOf(id: string): Promise<string> {
    const hash = createHash('sha256');
    for await (const chunk of await this.openFile(id)) {
      hash.update(chunk as Buffer);
    }
    return hash.digest('hex');
  }

  private async openFile(id: string): Promise<Readable> {
    try {
      return await this.files.open(id);
    } catch (error) {
      if (error instanceof ReportFileNotFoundError) {
        throw new GoneException('Report file is no longer available.');
      }
      throw error;
    }
  }
}
