import { Module } from '@nestjs/common';
import { AuditLogger } from './ports/audit-logger.js';
import { NoopAuditLogger } from './ports/noop-audit-logger.js';
import { EventPublisher } from './ports/event-publisher.js';
import { NoopEventPublisher } from './ports/noop-event-publisher.js';
import { InMemoryTransactionRunner } from './ports/in-memory-transaction-runner.js';
import { TransactionRunner } from './ports/transaction-runner.js';

/** Binds the ports shared by the feature modules to their current adapters. */
@Module({
  providers: [
    { provide: TransactionRunner, useClass: InMemoryTransactionRunner },
    { provide: AuditLogger, useClass: NoopAuditLogger },
    { provide: EventPublisher, useClass: NoopEventPublisher },
  ],
  exports: [TransactionRunner, AuditLogger, EventPublisher],
})
export class CommonModule {}
