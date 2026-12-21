import { describe, expect, it, vi } from 'vitest';
import type { TenantPrismaService } from '../../../database/tenant-prisma.service.js';
import type { NewEvidence } from './evidence.dao.js';
import { PrismaEvidenceDao } from './prisma-evidence.dao.js';

describe('PrismaEvidenceDao.create', () => {
  it('locks the beneficiary before numbering a replacement without a plan', async () => {
    const calls: string[] = [];
    const tx = {
      $executeRaw: vi.fn(async () => calls.push('lock')),
      evidence: {
        findFirst: vi.fn(async () => {
          calls.push('read');
          return null;
        }),
      },
    };
    const dao = new PrismaEvidenceDao({} as TenantPrismaService);

    await expect(
      dao.create(
        {
          iesId: 'ies',
          beneficiaryId: 'beneficiary',
          previousEvidenceId: 'previous',
        } as NewEvidence,
        tx,
      ),
    ).rejects.toThrow('Previous evidence not found.');
    expect(calls).toEqual(['lock', 'read']);
  });
});
