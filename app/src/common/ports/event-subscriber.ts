/** Registers handlers for events published by feature modules. */
export abstract class EventSubscriber {
  abstract subscribe(
    name: string,
    handler: (payload: object) => Promise<void>,
  ): void;
}
