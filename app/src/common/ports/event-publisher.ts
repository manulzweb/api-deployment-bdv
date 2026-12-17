/** Publishes domain events to the other modules. */
export abstract class EventPublisher {
  abstract publish(name: string, payload: object): Promise<void>;
}
