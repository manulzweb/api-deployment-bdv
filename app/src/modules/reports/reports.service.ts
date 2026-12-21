import {
  Injectable,
  ConflictException,
  NotFoundException,
  ForbiddenException,
  Logger,
  type OnModuleDestroy,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { MailerService } from '@nestjs-modules/mailer';
import type { AuthUser } from '../../common/decorators/index.js';
import { toPage } from '../../common/utils/to-page.js';
import { ReportsDao } from './dao/reports.dao.js';
import type { Job, RequestFilters, ExportQuery } from './reports.schema.js';
function url(id: string) {
  return '/api/v1/report-exports/' + id + '/file';
}
function view(j: Job) {
  return {
    id: j.id,
    status: j.status,
    filters: j.filters,
    rowCount: j.rowCount,
    createdAt: j.createdAt.toISOString(),
    finishedAt: j.finishedAt?.toISOString() ?? null,
    fileUrl: j.status === 'READY' ? url(j.id) : null,
  };
}
@Injectable()
export class ReportsService implements OnApplicationBootstrap, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private work?: Promise<void>;
  private readonly logger = new Logger(ReportsService.name);
  constructor(
    private readonly dao: ReportsDao,
    private readonly mail: MailerService,
  ) {}
  onApplicationBootstrap() {
    this.timer = setInterval(() => {
      if (this.work) return;
      this.work = this.drain()
        .catch(() => {
          this.logger.error('Report queue unavailable.');
        })
        .finally(() => {
          this.work = undefined;
        });
    }, 5000);
    this.timer.unref();
  }
  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.work;
  }
  async drain() {
    const job = await this.dao.claim();
    if (!job) return;
    let email: string;
    try {
      email = await this.dao.render(job);
    } catch {
      await this.dao.fail(job);
      this.logger.error('Report failed: ' + job.id);
      return;
    }
    try {
      const link = new URL(
        url(job.id),
        process.env.BETTER_AUTH_URL ?? 'http://localhost:3000',
      );
      await this.mail.sendMail({
        to: email,
        subject: 'Beca de tu Vida · Report ready',
        text: 'Sign in and download your report within 24 hours: ' + link.href,
      });
    } catch {
      this.logger.warn('Report notification failed: ' + job.id);
    }
  }
  async create(f: RequestFilters, u: AuthUser) {
    if (u.scope.type === 'STUDENT') throw new ForbiddenException();
    if (u.scope.type === 'IES' && f.iesId && u.scope.iesId !== f.iesId)
      throw new NotFoundException();
    const filters = u.scope.type === 'IES' ? { ...f, iesId: u.scope.iesId } : f;
    if (!(await this.dao.valid(filters))) throw new NotFoundException();
    const job = await this.dao.create(u, filters);
    if (!job) throw new ConflictException('A report is already pending.');
    return view(job);
  }
  async list(q: ExportQuery, u: AuthUser) {
    const { rows, total } = await this.dao.list(u, q);
    return toPage(rows.map(view), total, q);
  }
  async get(id: string, u: AuthUser) {
    const row = await this.dao.find(id, u, false);
    if (!row) throw new NotFoundException();
    return view(row);
  }
  async file(id: string, u: AuthUser) {
    const row = await this.dao.find(id, u, true);
    if (!row) throw new NotFoundException();
    if (!row.bytes) throw new ConflictException('Report unavailable.');
    const date = row.createdAt.toLocaleDateString('sv-SE', {
      timeZone: 'America/Bogota',
    });
    return {
      bytes: row.bytes,
      name: row.filters.reportType.toLowerCase() + '-' + date + '.xlsx',
    };
  }
}
