import { Module } from '@nestjs/common';
import { EventPublisher } from './ports/event-publisher.js';
import { NoopEventPublisher } from './ports/noop-event-publisher.js';

/**
 * Binds the ports shared by the feature modules that have no real adapter yet.
 * TransactionRunner comes from PrismaModule and AuditLogWriter from AuditModule.
 */
@Module({
  providers: [{ provide: EventPublisher, useClass: NoopEventPublisher }],
  exports: [EventPublisher],
})
export class CommonModule {}
