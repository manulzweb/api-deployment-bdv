import { Module } from '@nestjs/common';
import { AuditLogger } from './audit/audit-logger.js';
import { NoopAuditLogger } from './audit/noop-audit-logger.js';
import { EventPublisher } from './events/event-publisher.js';
import { NoopEventPublisher } from './events/noop-event-publisher.js';
import { InMemoryTransactionRunner } from './persistence/in-memory-transaction-runner.js';
import { TransactionRunner } from './persistence/transaction-runner.js';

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
