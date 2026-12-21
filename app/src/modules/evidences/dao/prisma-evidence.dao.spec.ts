import { ConflictException, NotFoundException } from '@nestjs/common';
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

  describe('with a plan', () => {
    const tenants = {
      schemaOf: vi.fn(async () => 'ies_sim'),
    } as unknown as TenantPrismaService;
    const withPlan = {
      iesId: 'ies',
      beneficiaryId: 'beneficiary',
      periodId: 'period',
      planId: 'plan',
    } as NewEvidence;

    function planTx(plan: { status: string } | undefined) {
      return {
        $executeRaw: vi.fn(async () => 1),
        $queryRaw: vi.fn(async () => (plan ? [plan] : [])),
        beneficiary: { findUnique: vi.fn(async () => ({ status: 'ACTIVE' })) },
        evidence: { create: vi.fn(async ({ data }) => data) },
      };
    }

    it.each([
      'IN_REVIEW',
      'REPORT_SUBMITTED',
      'COMPLETED',
      'PARTIAL',
      'NOT_COMPLETED',
    ])('rejects the upload with a 409 while the plan is %s', async (status) => {
      const tx = planTx({ status });

      await expect(
        new PrismaEvidenceDao(tenants).create(withPlan, tx),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(tx.evidence.create).not.toHaveBeenCalled();
    });

    it('stores the evidence of a plan in execution', async () => {
      const tx = planTx({ status: 'IN_PROGRESS' });

      await new PrismaEvidenceDao(tenants).create(withPlan, tx);

      expect(tx.evidence.create).toHaveBeenCalledOnce();
    });

    it('answers 404 for a plan of another beneficiary or period', async () => {
      const tx = planTx(undefined);

      await expect(
        new PrismaEvidenceDao(tenants).create(withPlan, tx),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('a new version', () => {
    const replacement = {
      iesId: 'ies',
      beneficiaryId: 'beneficiary',
      periodId: 'period',
      evidenceType: 'REPORT',
      previousEvidenceId: 'v1',
    } as NewEvidence;

    function versionTx(newer: { id: string } | null) {
      return {
        $executeRaw: vi.fn(async () => 1),
        evidence: {
          findFirst: vi
            .fn()
            .mockResolvedValueOnce({ id: 'v1', version: 1 })
            .mockResolvedValueOnce(newer),
          create: vi.fn(async ({ data }) => data),
        },
      };
    }

    it('numbers the version after the latest one and keeps it', async () => {
      const tx = versionTx(null);

      await new PrismaEvidenceDao({} as TenantPrismaService).create(
        replacement,
        tx,
      );

      expect(tx.evidence.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ previousEvidenceId: 'v1', version: 2 }),
      });
    });

    it('answers 409 when the previous evidence already has a newer version', async () => {
      const tx = versionTx({ id: 'v2' });

      await expect(
        new PrismaEvidenceDao({} as TenantPrismaService).create(
          replacement,
          tx,
        ),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(tx.evidence.create).not.toHaveBeenCalled();
    });
  });

  describe('attached to an interview or a tracking record', () => {
    const base = {
      iesId: 'ies',
      beneficiaryId: 'beneficiary',
      periodId: 'period',
    } as NewEvidence;

    function attachTx(found: boolean) {
      const lookup = vi.fn(async () => (found ? { id: 'x' } : null));
      return {
        interview: { findFirst: lookup },
        trackingRecord: { findFirst: lookup },
        evidence: { create: vi.fn(async ({ data }) => data) },
      };
    }

    it.each([
      ['interviewId', 'Interview'],
      ['trackingRecordId', 'Tracking record'],
    ])(
      'answers 404 for a %s of another beneficiary or period',
      async (field, label) => {
        const tx = attachTx(false);

        await expect(
          new PrismaEvidenceDao({} as TenantPrismaService).create(
            { ...base, [field]: 'x' },
            tx,
          ),
        ).rejects.toThrow(
          `${label} not found for this beneficiary and period.`,
        );
        expect(tx.evidence.create).not.toHaveBeenCalled();
      },
    );

    it('stores the evidence with the interview and the tracking record', async () => {
      const tx = attachTx(true);

      await new PrismaEvidenceDao({} as TenantPrismaService).create(
        { ...base, interviewId: 'i-1', trackingRecordId: 't-1' },
        tx,
      );

      expect(tx.interview.findFirst).toHaveBeenCalledWith({
        where: { id: 'i-1', beneficiaryId: 'beneficiary', periodId: 'period' },
        select: { id: true },
      });
      expect(tx.evidence.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          interviewId: 'i-1',
          trackingRecordId: 't-1',
        }),
      });
    });
  });
});
