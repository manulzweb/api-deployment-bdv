import type { ExecutionContext } from '@nestjs/common';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import type { AccessScope } from '../decorators/index.js';
import {
  INCOMPLETE_IES_HEADER,
  IncompleteDataInterceptor,
} from './incomplete-data.interceptor.js';

async function headerFor(
  missing: string[],
  scope: AccessScope | undefined,
  method = 'GET',
) {
  const setHeader = vi.fn();
  const context = {
    switchToHttp: () => ({
      getRequest: () => ({ method, user: scope && { scope } }),
      getResponse: () => ({ setHeader }),
    }),
  } as unknown as ExecutionContext;
  const interceptor = new IncompleteDataInterceptor({
    missingIes: async () => missing,
  });
  await interceptor.intercept(context, { handle: () => of('body') });
  return setHeader.mock.calls;
}

describe('IncompleteDataInterceptor', () => {
  it('names every missing IES to a global user', async () => {
    expect(await headerFor(['a', 'b'], { type: 'GLOBAL' })).toEqual([
      [INCOMPLETE_IES_HEADER, 'a,b'],
    ]);
  });

  it('names to an operator only its own IES', async () => {
    const operator: AccessScope = { type: 'IES', iesId: 'a' };

    expect(await headerFor(['a', 'b'], operator)).toEqual([
      [INCOMPLETE_IES_HEADER, 'a'],
    ]);
    expect(await headerFor(['b'], operator)).toEqual([]);
  });

  it('says nothing with complete data, without a user or when writing', async () => {
    expect(await headerFor([], { type: 'GLOBAL' })).toEqual([]);
    expect(await headerFor(['a'], undefined)).toEqual([]);
    expect(await headerFor(['a'], { type: 'GLOBAL' }, 'POST')).toEqual([]);
  });
});
