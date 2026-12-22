import {
  AttemptLimiter,
  type AttemptResult,
  type AttemptWindow,
} from '../../common/ports/attempt-limiter.js';
import type { PrismaService } from '../prisma.service.js';

/** Sliding window log in PostgreSQL, one lock per key; only while Redis is down. */
export class PostgresAttemptLimiter extends AttemptLimiter {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  hit(
    key: string,
    { windowSeconds, limit }: AttemptWindow,
  ): Promise<AttemptResult> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
      await tx.$executeRaw`DELETE FROM public.login_attempts
        WHERE key = ${key} AND at <= now() - make_interval(secs => ${windowSeconds})`;
      const [found] = await tx.$queryRaw<{ count: number; age: number }[]>`
        SELECT count(*)::int AS count,
          coalesce(extract(epoch FROM now() - min(at)), 0)::float AS age
        FROM public.login_attempts WHERE key = ${key}`;
      const count = found?.count ?? 0;
      const allowed = limit === undefined || count < limit;
      if (allowed) {
        await tx.$executeRaw`INSERT INTO public.login_attempts (key) VALUES (${key})`;
      }
      return {
        allowed,
        count: allowed ? count + 1 : count,
        retryAfterSeconds: Math.ceil(windowSeconds - (found?.age ?? 0)),
      };
    });
  }

  async release(key: string): Promise<void> {
    await this.prisma
      .$executeRaw`DELETE FROM public.login_attempts WHERE ctid = (
      SELECT ctid FROM public.login_attempts WHERE key = ${key} ORDER BY at DESC LIMIT 1)`;
  }

  async reset(key: string): Promise<void> {
    await this.prisma
      .$executeRaw`DELETE FROM public.login_attempts WHERE key = ${key}`;
  }
}
