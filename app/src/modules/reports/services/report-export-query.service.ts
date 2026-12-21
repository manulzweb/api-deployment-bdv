import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import type { Page } from '../../../common/dto/page.js';
import { toPage } from '../../../common/utils/to-page.js';
import { ReportExportDao } from '../dao/report-export.dao.js';
import type { ReportExportQueryDto } from '../dto/report-export-query.dto.js';
import type { ReportExport } from '../reports.types.js';
import { ownerOf } from './report-owner.js';

/** A ready file and the export it belongs to. */
export interface ReportDownload {
  export: ReportExport;
  bytes: Uint8Array;
}

/** Reads the exports of the signed-in user. Exports of others respond 404. */
@Injectable()
export class ReportExportQueryService {
  constructor(private readonly exports: ReportExportDao) {}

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

  /** The file of a ready export; 409 while pending, after failing or once expired. */
  async download(id: string, user: AuthUser): Promise<ReportDownload> {
    const found = await this.exports.findOwnedWithFile(id, ownerOf(user));
    if (!found) throw new NotFoundException();
    if (!found.bytes) throw new ConflictException('Report unavailable.');
    return { export: found.export, bytes: found.bytes };
  }
}
