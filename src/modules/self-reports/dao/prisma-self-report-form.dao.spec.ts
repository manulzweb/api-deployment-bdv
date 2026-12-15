import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { syntheticForm } from '../../../../test/fixtures/self-reports.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { PrismaSelfReportFormDao } from './prisma-self-report-form.dao.js';
import { InvalidSelfReportFormError } from './self-report-form.dao.js';

const row = (questions: unknown, id = 'form-v1') => ({
  id,
  version: 1,
  questions,
  active: true,
  createdAt: new Date('2027-01-01T00:00:00.000Z'),
});

async function daoReturning(rows: unknown[]) {
  const findMany = vi.fn().mockResolvedValue(rows);
  const moduleRef = await Test.createTestingModule({
    providers: [
      PrismaSelfReportFormDao,
      { provide: PrismaService, useValue: { selfReportForm: { findMany } } },
    ],
  }).compile();
  return { dao: moduleRef.get(PrismaSelfReportFormDao), findMany };
}

describe('PrismaSelfReportFormDao (unit, Prisma replaced)', () => {
  it('asks for the active versions, lowest first, and parses the questions', async () => {
    const { questions } = syntheticForm();
    const { dao, findMany } = await daoReturning([row(questions)]);

    await expect(dao.findActive()).resolves.toEqual([syntheticForm()]);
    expect(findMany).toHaveBeenCalledWith({
      where: { active: true },
      orderBy: { version: 'asc' },
    });
  });

  it('returns every active version, so the service can refuse to pick one', async () => {
    const { questions } = syntheticForm();
    const { dao } = await daoReturning([
      row(questions, 'form-v1'),
      row(questions, 'form-v2'),
    ]);

    await expect(dao.findActive()).resolves.toHaveLength(2);
  });

  it.each([
    ['an unknown question shape', [{ id: 'q1', secret: 'free text' }]],
    [
      'the format of the simulated seed',
      [{ id: 'mood', text: 'Q', type: 'text' }],
    ],
    ['no questions', []],
    ['an object instead of a list', { q1: 'free text' }],
  ])(
    'rejects %s without copying the questions into the error',
    async (_case, questions) => {
      const { dao } = await daoReturning([row(questions)]);

      const failure = dao.findActive();
      await expect(failure).rejects.toThrow(InvalidSelfReportFormError);
      await expect(failure).rejects.not.toThrow(/free text/);
    },
  );
});
