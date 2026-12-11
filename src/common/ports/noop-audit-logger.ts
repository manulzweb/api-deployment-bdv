import { Injectable } from '@nestjs/common';
import { AuditLogger } from './audit-logger.js';

/** Discards entries while the audited records only live in memory. */
@Injectable()
export class NoopAuditLogger extends AuditLogger {
  record(): Promise<void> {
    return Promise.resolve();
  }
}
