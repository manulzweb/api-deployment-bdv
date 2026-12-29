// The real queue on Redis, with the user of deploy/compose/docker-compose.dev.yml.
import { randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { Queue } from 'bullmq';
import {
  GenericContainer,
  Wait,
  type StartedTestContainer,
} from 'testcontainers';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  PermanentJobError,
  type QueuedJob,
} from '../../../src/common/ports/job-queue.js';
import {
  JOB_POLICIES,
  JOB_SCHEDULES,
  JobName,
  QueueName,
} from '../../../src/config/background-jobs.js';
import { BullJobQueue } from '../../../src/database/queue/bull-job-queue.js';
import {
  createQueueClient,
  queueOptions,
} from '../../../src/database/queue/queue-connection.js';
import type { TrackingSweep } from '../../../src/modules/academic-tracking/services/tracking-sweep.service.js';
import type { AlertSweep } from '../../../src/modules/notifications/alert-sweep.service.js';
import type { ReportExportWorker } from '../../../src/modules/reports/services/report-export-worker.service.js';
import type { RiskWorker } from '../../../src/modules/risk/services/risk-worker.service.js';
import { BackgroundWorker } from '../../../src/worker/processors/background-worker.service.js';

const password = randomBytes(16).toString('hex');
const risk = (id: string): QueuedJob => ({
  name: JobName.RISK_EVALUATION,
  id,
  data: { revision: id },
});
const report = (id: string): QueuedJob => ({
  name: JobName.REPORT_GENERATION,
  id,
  data: { exportId: id },
});

describe('Background jobs on Redis (integration)', () => {
  let redis: StartedTestContainer;
  let api: BullJobQueue;
  let inspector: Queue;
  let client: ReturnType<typeof createQueueClient>;

  beforeAll(async () => {
    redis = await new GenericContainer('redis:7.4-alpine')
      .withCommand([
        'redis-server',
        ...['--user', 'default', 'off'],
        ...['--user', 'bdv', 'on', `>${password}`, '~bdv:*'],
        ...['+@all', '-@dangerous'],
        ...['--user', 'admin', 'on', `>${password}`, '~*', '+@all'],
      ])
      .withExposedPorts(6379)
      .withWaitStrategy(Wait.forLogMessage('Ready to accept connections'))
      .start();
    const url = `redis://bdv:${password}@${redis.getHost()}:${redis.getMappedPort(6379)}`;
    vi.stubEnv('REDIS_SECURITY_URL', url);
    // The real waits are minutes long.
    JOB_POLICIES[JobName.RISK_EVALUATION].backoffMs = 100;
    JOB_POLICIES[JobName.REPORT_GENERATION].backoffMs = 100;
    api = new BullJobQueue(url);
    client = createQueueClient(url);
    inspector = new Queue(QueueName.BACKGROUND, queueOptions(client));
  }, 120_000);

  afterAll(async () => {
    vi.unstubAllEnvs();
    await api?.onModuleDestroy();
    await inspector?.close();
    if (client?.isOpen) client.destroy();
    await redis?.stop();
  });

  function startWorker(overrides: {
    evaluate?: (job: { revision: string }) => Promise<void>;
    generate?: (id: string) => Promise<void>;
  }) {
    const handlers = {
      announce: vi.fn().mockResolvedValue(undefined),
      detect: vi.fn().mockResolvedValue(undefined),
      dispatch: vi.fn().mockResolvedValue(undefined),
      generateMissing: vi.fn().mockResolvedValue(undefined),
      maintain: vi.fn().mockResolvedValue(undefined),
      evaluate: vi.fn(overrides.evaluate ?? (async () => undefined)),
      generate: vi.fn(overrides.generate ?? (async () => undefined)),
    };
    const worker = new BackgroundWorker(
      handlers as unknown as AlertSweep,
      handlers as unknown as RiskWorker,
      handlers as unknown as ReportExportWorker,
      handlers as unknown as TrackingSweep,
    );
    worker.onApplicationBootstrap();
    return { worker, handlers };
  }

  it('queues a job once, by its id, and runs it when a worker starts', async () => {
    await api.add([report('one'), risk('r1')]);
    await api.add([report('one')]);

    const { worker, handlers } = startWorker({});
    await vi.waitFor(() => {
      expect(handlers.generate).toHaveBeenCalledWith('one');
      expect(handlers.evaluate).toHaveBeenCalledWith({ revision: 'r1' });
      expect(handlers.dispatch).toHaveBeenCalled();
      expect(handlers.maintain).toHaveBeenCalled();
      expect(handlers.announce).toHaveBeenCalled();
      expect(handlers.detect).toHaveBeenCalled();
      expect(handlers.generateMissing).toHaveBeenCalled();
    }, 10_000);
    await worker.onModuleDestroy();

    expect(handlers.generate).toHaveBeenCalledOnce();
    expect(await inspector.getJobSchedulersCount()).toBe(JOB_SCHEDULES.length);
  }, 30_000);

  it('serves the waiting jobs by priority, not by arrival', async () => {
    await api.add([risk('p1'), risk('p2')]);
    await inspector.add(JobName.ALERT_NOTICES, {}, { priority: 1 });

    const waiting = await inspector.getJobs(['prioritized'], 0, -1, true);
    const names = waiting.map(({ name }) => name);
    expect(names.indexOf(JobName.ALERT_NOTICES)).toBeLessThan(
      names.indexOf(JobName.RISK_EVALUATION),
    );
    await inspector.drain();
  });

  it('retries a failure until its attempts end, and never a permanent one', async () => {
    await api.add([risk('broken'), report('denied'), report('flaky')]);
    let flaky = 0;
    const { worker, handlers } = startWorker({
      evaluate: () => Promise.reject(new Error('down')),
      generate: async (id) => {
        if (id === 'denied') throw new PermanentJobError('no access');
        if (flaky++ === 0) throw new Error('once');
      },
    });

    const attempts = JOB_POLICIES[JobName.RISK_EVALUATION].attempts;
    await vi.waitFor(
      () => expect(handlers.evaluate).toHaveBeenCalledTimes(attempts),
      15_000,
    );
    // Longer than another retry would take.
    await sleep(2_500);
    await worker.onModuleDestroy();

    expect(handlers.evaluate).toHaveBeenCalledTimes(attempts);
    expect(handlers.generate.mock.calls.map(([id]) => id).sort()).toEqual([
      'denied',
      'flaky',
      'flaky',
    ]);
  }, 40_000);

  it('finishes the running job before it stops', async () => {
    let finished = false;
    const { worker, handlers } = startWorker({
      generate: async () => {
        await sleep(1_000);
        finished = true;
      },
    });
    await api.add([report('slow')]);
    await vi.waitFor(() => expect(handlers.generate).toHaveBeenCalled(), 5_000);

    await worker.onModuleDestroy();

    expect(finished).toBe(true);
  }, 20_000);

  it('programs its jobs again when Redis comes back empty', async () => {
    const { worker, handlers } = startWorker({});
    await vi.waitFor(() => expect(handlers.dispatch).toHaveBeenCalled(), 5_000);
    await asAdmin('flushall');
    await asAdmin('client', 'kill', 'type', 'normal');
    handlers.dispatch.mockClear();

    await vi.waitFor(
      () => expect(handlers.dispatch.mock.calls.length).toBeGreaterThan(1),
      20_000,
    );
    expect(await inspector.getJobSchedulersCount()).toBe(JOB_SCHEDULES.length);
    await worker.onModuleDestroy();
  }, 40_000);

  it('keeps adding jobs after Redis restarts and forgets the scripts', async () => {
    await api.add([report('before-restart')]);
    await asAdmin('flushall');
    await asAdmin('script', 'flush');

    await api.add([report('after-restart')]);

    const { worker, handlers } = startWorker({});
    await vi.waitFor(
      () => expect(handlers.generate).toHaveBeenCalledWith('after-restart'),
      5_000,
    );
    await worker.onModuleDestroy();
  }, 20_000);

  it('does not hold a request while Redis does not answer', async () => {
    await asAdmin('client', 'pause', '2000', 'all');

    const started = Date.now();
    await api.add([report('during-outage')]);

    expect(Date.now() - started).toBeLessThan(1_500);
  }, 20_000);

  /** The user of the application may not run these commands. */
  async function asAdmin(...command: string[]) {
    const { exitCode, output } = await redis.exec([
      ...['redis-cli', '--user', 'admin', '--pass', password],
      ...command,
    ]);
    if (exitCode !== 0) throw new Error(output);
  }
});
