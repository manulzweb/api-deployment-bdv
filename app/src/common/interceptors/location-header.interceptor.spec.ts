import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { LocationHeaderInterceptor } from './location-header.interceptor.js';

const run = async (method: string, statusCode: number, body: unknown) => {
  const response = { statusCode, location: vi.fn() };
  const context = {
    switchToHttp: () => ({
      getRequest: () => ({ method, path: '/api/v1/ies' }),
      getResponse: () => response,
    }),
  } as unknown as ExecutionContext;
  const next: CallHandler = { handle: () => of(body) };

  await lastValueFrom(new LocationHeaderInterceptor().intercept(context, next));
  return response.location;
};

describe('LocationHeaderInterceptor', () => {
  it('points a creation at the new resource', async () => {
    const location = await run('POST', 201, { id: 'a b' });

    expect(location).toHaveBeenCalledWith('/api/v1/ies/a%20b');
  });

  it('leaves other answers alone', async () => {
    await expect(run('POST', 200, { id: 'x' })).resolves.not.toHaveBeenCalled();
    await expect(
      run('PATCH', 201, { id: 'x' }),
    ).resolves.not.toHaveBeenCalled();
    await expect(
      run('POST', 201, { name: 'x' }),
    ).resolves.not.toHaveBeenCalled();
    await expect(run('POST', 201, null)).resolves.not.toHaveBeenCalled();
  });
});
