import { describe, expect, it } from 'vitest';
import type { Prisma } from '../../../generated/prisma/client.js';
import { toIes } from './prisma-ies.dao.js';

describe('toIes', () => {
  it('maps only public entity fields and restores status', () => {
    const now = new Date('2026-01-01T00:00:00Z');
    const row = {
      id: 'ies-1',
      name: 'Example',
      taxId: '123',
      schemaName: 'ies_example_abc123',
      contactInfo: null,
      status: 'DRAFT',
      delegatesGradingModel: false,
      schemaUnavailableSince: null,
      schemaProvisionedAt: null,
      createdAt: now,
      updatedAt: now,
    } satisfies Prisma.IesGetPayload<object>;

    expect(toIes(row)).toEqual({
      id: 'ies-1',
      name: 'Example',
      taxId: '123',
      contactInfo: null,
      status: 'DRAFT',
      delegatesGradingModel: false,
      createdAt: now,
      updatedAt: now,
    });
  });
});
