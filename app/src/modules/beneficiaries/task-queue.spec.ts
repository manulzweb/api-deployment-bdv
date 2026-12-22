import { describe, expect, it } from 'vitest';
import { TaskQueue } from './task-queue.js';

/** A task that ends when the test says so. */
const deferred = () => {
  let finish = () => {};
  const done = new Promise<void>((resolve) => {
    finish = resolve;
  });
  return { done, finish };
};

describe('TaskQueue', () => {
  it('runs at most the given number of tasks at once, in arrival order', async () => {
    const queue = new TaskQueue(2);
    const started: number[] = [];
    const tasks = [deferred(), deferred(), deferred()];
    const runs = tasks.map((task, index) =>
      queue.run(async () => {
        started.push(index);
        await task.done;
      }),
    );
    await Promise.resolve();
    expect(started).toEqual([0, 1]);

    tasks[0]?.finish();
    await runs[0];
    await Promise.resolve();
    expect(started).toEqual([0, 1, 2]);

    tasks[1]?.finish();
    tasks[2]?.finish();
    await Promise.all(runs);
  });

  it('keeps going after a task fails', async () => {
    const queue = new TaskQueue(1);
    const failing = queue.run(() => Promise.reject(new Error('mail down')));
    let ran = false;
    const next = queue.run(async () => {
      ran = true;
    });

    await expect(failing).rejects.toThrow('mail down');
    await next;
    expect(ran).toBe(true);
  });

  it.each([0, 1.5, Number.NaN])('rejects a concurrency of %s', (value) => {
    expect(() => new TaskQueue(value)).toThrow('concurrency');
  });
});
