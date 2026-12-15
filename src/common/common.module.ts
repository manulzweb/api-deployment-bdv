import { Module } from '@nestjs/common';
import { EventPublisher } from './ports/event-publisher.js';
import { EventSubscriber } from './ports/event-subscriber.js';
import { InProcessEventPublisher } from './ports/in-process-event-publisher.js';

/** Binds the event ports to one shared in-process bus. */
@Module({
  providers: [
    InProcessEventPublisher,
    { provide: EventPublisher, useExisting: InProcessEventPublisher },
    { provide: EventSubscriber, useExisting: InProcessEventPublisher },
  ],
  exports: [EventPublisher, EventSubscriber],
})
export class CommonModule {}
