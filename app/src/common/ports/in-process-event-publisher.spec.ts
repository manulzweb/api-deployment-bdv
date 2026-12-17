import { InProcessEventPublisher } from './in-process-event-publisher.js';

describe('InProcessEventPublisher', () => {
  it('awaits handlers in registration order', async () => {
    const publisher = new InProcessEventPublisher();
    const calls: string[] = [];
    publisher.subscribe('sample', async () => void calls.push('first'));
    publisher.subscribe('sample', async () => void calls.push('second'));

    await publisher.publish('sample', {});

    expect(calls).toEqual(['first', 'second']);
  });

  it('continues after a handler fails', async () => {
    const publisher = new InProcessEventPublisher();
    const calls: string[] = [];
    publisher.subscribe('sample', async () => {
      throw new Error('failed');
    });
    publisher.subscribe('sample', async () => void calls.push('next'));

    await expect(publisher.publish('sample', {})).resolves.toBeUndefined();
    expect(calls).toEqual(['next']);
  });

  it('ignores unknown events', async () => {
    const publisher = new InProcessEventPublisher();
    await expect(publisher.publish('unknown', {})).resolves.toBeUndefined();
  });
});
