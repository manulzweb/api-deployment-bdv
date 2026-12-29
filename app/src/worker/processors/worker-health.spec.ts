import { Logger } from '@nestjs/common';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkerHealth } from './worker-health.js';

describe('WorkerHealth', () => {
  let folder: string;
  let file: string;
  let health: WorkerHealth;

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'worker-health-'));
    file = join(folder, 'beat');
    health = new WorkerHealth(file);
  });

  afterEach(() => {
    health.stop();
    rmSync(folder, { recursive: true, force: true });
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('logs a repeated queue error once a minute', () => {
    const log = vi.spyOn(Logger.prototype, 'error').mockReturnValue(undefined);
    vi.useFakeTimers();

    health.report('risk', new Error('OOM command not allowed'));
    health.report('risk', new Error('OOM command not allowed'));
    expect(log).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(60_000);
    health.report('risk', new Error('OOM command not allowed'));
    expect(log).toHaveBeenCalledTimes(2);
  });

  it('does not beat right after a queue error', async () => {
    vi.spyOn(Logger.prototype, 'error').mockReturnValue(undefined);
    health.report('risk', new Error('OOM command not allowed'));

    await health.beat(() => Promise.resolve(true));

    expect(existsSync(file)).toBe(false);
  });

  it('beats only while the worker can take jobs', async () => {
    vi.spyOn(Logger.prototype, 'error').mockReturnValue(undefined);

    await health.beat(() => Promise.resolve(false));
    await health.beat(() => Promise.reject(new Error('Redis is down')));
    expect(existsSync(file)).toBe(false);

    vi.useFakeTimers();
    vi.advanceTimersByTime(60_000);
    vi.useRealTimers();
    health = new WorkerHealth(file);
    await health.beat(() => Promise.resolve(true));
    expect(existsSync(file)).toBe(true);
  });
});
