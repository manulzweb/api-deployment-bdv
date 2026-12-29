import {
  NotFoundException,
  type CallHandler,
  type ExecutionContext,
} from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { firstValueFrom, of, throwError } from 'rxjs';
import { describe, expect, it } from 'vitest';
import type { ConsolidatedReadKind } from '../decorators/consolidated-read.decorator.js';
import type { AccessScope } from '../decorators/index.js';
import { ConsolidatedReadInterceptor } from './consolidated-read.interceptor.js';

const GLOBAL: AccessScope = { type: 'GLOBAL' } as AccessScope;
const own = (iesId: string) => ({ type: 'IES', iesId }) as AccessScope;
const unavailable = {
  response: { errorCode: 'IES_DATA_UNAVAILABLE', iesIds: ['ies-b'] },
};

/** Runs a request while the missing IES go through `states`, one per check. */
async function run(options: {
  states: string[][];
  kind?: ConsolidatedReadKind | null;
  scope?: AccessScope;
  query?: Record<string, string>;
  handler?: CallHandler;
  classKind?: 'record';
}) {
  const { kind = 'list', scope = GLOBAL, query = {} } = options;
  let call = 0;
  const interceptor = new ConsolidatedReadInterceptor(
    {
      getAllAndOverride: () => kind ?? options.classKind,
    } as unknown as Reflector,
    {
      missingIes: async () =>
        options.states[Math.min(call++, options.states.length - 1)] ?? [],
    },
  );
  const context = {
    getClass: () => Object,
    getHandler: () => run,
    switchToHttp: () => ({
      getRequest: () => ({
        user: { scope },
        query,
      }),
    }),
  } as unknown as ExecutionContext;
  const result = await interceptor.intercept(
    context,
    options.handler ?? { handle: () => of('body') },
  );
  return firstValueFrom(result);
}

const notFound = { handle: () => throwError(() => new NotFoundException()) };

describe('ConsolidatedReadInterceptor', () => {
  it('rejects a list over an unavailable IES', async () => {
    await expect(run({ states: [['ies-b']] })).rejects.toMatchObject(
      unavailable,
    );
    await expect(
      run({ states: [['ies-b']], scope: own('ies-b') }),
    ).rejects.toMatchObject(unavailable);
  });

  it('serves the IES that are not affected', async () => {
    await expect(
      run({ states: [['ies-b']], query: { iesId: 'ies-a' } }),
    ).resolves.toBe('body');
    await expect(
      run({ states: [['ies-b']], scope: own('ies-a') }),
    ).resolves.toBe('body');
    // Asking for another IES does not widen or dodge the scope of the user.
    await expect(
      run({
        states: [['ies-b']],
        scope: own('ies-b'),
        query: { iesId: 'ies-a' },
      }),
    ).rejects.toMatchObject(unavailable);
  });

  it('rejects the answer when an IES leaves while the query runs', async () => {
    await expect(run({ states: [[], ['ies-b']] })).rejects.toMatchObject(
      unavailable,
    );
  });

  it('serves a record it finds and doubts one it does not', async () => {
    await expect(run({ states: [['ies-b']], kind: 'record' })).resolves.toBe(
      'body',
    );
    await expect(
      run({ states: [['ies-b']], kind: 'record', handler: notFound }),
    ).rejects.toMatchObject(unavailable);
    await expect(
      run({ states: [[]], kind: 'record', handler: notFound }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('doubts a write that cannot find its record', async () => {
    await expect(
      run({
        states: [['ies-b']],
        kind: null,
        classKind: 'record',
        handler: notFound,
      }),
    ).rejects.toMatchObject(unavailable);
  });

  it('compares the filter as the schemas read it', async () => {
    await expect(
      run({ states: [['ies-b']], query: { iesId: 'ies-b ' } }),
    ).rejects.toMatchObject(unavailable);
  });

  it('ignores handlers that do not read consolidated data', async () => {
    await expect(run({ states: [['ies-b']], kind: null })).resolves.toBe(
      'body',
    );
  });
});
