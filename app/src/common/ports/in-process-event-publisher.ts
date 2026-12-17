import { Injectable, Logger } from '@nestjs/common';
import { describeError } from '../utils/error-details.js';
import { EventPublisher } from './event-publisher.js';
import type { EventSubscriber } from './event-subscriber.js';

type EventHandler = (payload: object) => Promise<void>;

/** Delivers events to registered handlers in registration order. */
@Injectable()
export class InProcessEventPublisher
  extends EventPublisher
  implements EventSubscriber
{
  private readonly logger = new Logger(InProcessEventPublisher.name);
  private readonly handlers = new Map<string, EventHandler[]>();

  subscribe(name: string, handler: EventHandler): void {
    const handlers = this.handlers.get(name) ?? [];
    handlers.push(handler);
    this.handlers.set(name, handlers);
  }

  async publish(name: string, payload: object): Promise<void> {
    const handlers = this.handlers.get(name) ?? [];
    for (const handler of handlers) {
      try {
        await handler(payload);
      } catch (error) {
        this.logger.error(
          `Event handler failed for ${name}: ${describeError(error)}`,
        );
      }
    }
  }
}
