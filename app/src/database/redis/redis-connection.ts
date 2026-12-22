import { Logger } from '@nestjs/common';
import { createClient } from 'redis';
import { describeError } from '../../common/utils/error-details.js';

const CONNECT_TIMEOUT_MS = 2_000;
const COMMAND_TIMEOUT_MS = 200;
const FAILURES_TO_OPEN = 5;
const OPEN_MS = 5_000;
const MAX_RECONNECT_DELAY_MS = 5_000;

export type RedisClient = ReturnType<typeof createClient>;

class RedisUnavailableError extends Error {
  constructor(name: string) {
    super(`Redis ${name} is not available.`);
    this.name = RedisUnavailableError.name;
  }
}

/**
 * One client of one Redis instance. Commands are never queued while it is down
 * nor retried, so a caller falls back at once; after repeated failures the
 * circuit opens and nothing is sent for a while.
 */
export class RedisConnection {
  private readonly logger: Logger;
  private readonly client: RedisClient;
  private failures = 0;
  private openUntil = 0;
  private degraded = false;
  private readonly recoveryListeners: (() => void)[] = [];

  constructor(
    private readonly name: string,
    url: string,
  ) {
    this.logger = new Logger(`Redis:${name}`);
    this.client = createClient({
      url,
      disableOfflineQueue: true,
      socket: {
        connectTimeout: CONNECT_TIMEOUT_MS,
        reconnectStrategy: (retries) =>
          Math.min(2 ** retries * 50, MAX_RECONNECT_DELAY_MS) +
          Math.floor(Math.random() * 100),
      },
    });
    this.client.on('error', (error: unknown) => this.markDegraded(error));
    this.client.on('ready', () => this.markRecovered());
  }

  async connect(): Promise<void> {
    // The client keeps retrying on its own; the API starts without Redis.
    const connected = this.client.connect().catch((error: unknown) => {
      this.markDegraded(error);
    });
    await withTimeout(connected, CONNECT_TIMEOUT_MS).catch((error: unknown) => {
      this.markDegraded(error);
    });
  }

  get healthy(): boolean {
    return this.client.isReady && Date.now() >= this.openUntil;
  }

  onRecovery(listener: () => void): void {
    this.recoveryListeners.push(listener);
  }

  /** Runs a command; throws on any failure. */
  async run<T>(command: (client: RedisClient) => Promise<T>): Promise<T> {
    if (!this.healthy) throw new RedisUnavailableError(this.name);
    try {
      const result = await withTimeout(
        command(this.client),
        COMMAND_TIMEOUT_MS,
      );
      this.failures = 0;
      return result;
    } catch (error) {
      this.failures += 1;
      if (this.failures >= FAILURES_TO_OPEN) {
        this.failures = 0;
        this.openUntil = Date.now() + OPEN_MS;
      }
      this.markDegraded(error);
      throw new RedisUnavailableError(this.name);
    }
  }

  async close(): Promise<void> {
    if (this.client.isReady) await this.client.close();
    else if (this.client.isOpen) this.client.destroy();
  }

  private markDegraded(error: unknown): void {
    if (this.degraded) return;
    this.degraded = true;
    this.logger.warn(`Degraded: ${describeError(error)}`);
  }

  private markRecovered(): void {
    if (this.degraded) this.logger.log('Recovered.');
    this.degraded = false;
    this.failures = 0;
    this.openUntil = 0;
    for (const listener of this.recoveryListeners) listener();
  }
}

async function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Redis timeout')), ms);
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
