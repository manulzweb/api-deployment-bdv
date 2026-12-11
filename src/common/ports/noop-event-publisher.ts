import { Injectable } from '@nestjs/common';
import { EventPublisher } from './event-publisher.js';

/** Discards events until a module subscribes to them. */
@Injectable()
export class NoopEventPublisher extends EventPublisher {
  publish(): Promise<void> {
    return Promise.resolve();
  }
}
