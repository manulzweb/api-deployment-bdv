import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { syntheticForm } from '../../../../test/fixtures/self-reports.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { PrismaSelfReportFormDao } from './prisma-self-report-form.dao.js';
import { InvalidSelfReportFormError } from './self-report-form.dao.js';

const form = syntheticForm();

/** The copy of the synthetic questions, as the column stores it. */
const storedQuestions = form.questions.map(({ id, options, ...question }) => ({
  questionId: id,
  ...question,
  options: options.map(({ questionId: _owner, ...option }) => option),
}));

const row = (
  overrides: { questions?: unknown; trendBands?: unknown } = {},
) => ({
  id: 'form-v1',
  version: 1,
  active: true,
  createdAt: form.createdAt,
  questions: storedQuestions,
  trendBands: form.trendBands,
  ...overrides,
});

async function daoReturning(found: unknown) {
  const findFirst = vi.fn().mockResolvedValue(found);
  const moduleRef = await Test.createTestingModule({
    providers: [
      PrismaSelfReportFormDao,
      { provide: PrismaService, useValue: { selfReportForm: { findFirst } } },
    ],
  }).compile();
  return { dao: moduleRef.get(PrismaSelfReportFormDao), findFirst };
}

describe('PrismaSelfReportFormDao (unit, Prisma replaced)', () => {
  it('takes the active version with the highest number as the current one', async () => {
    const { dao, findFirst } = await daoReturning(row());

    await expect(dao.findCurrent()).resolves.toEqual(form);
    expect(findFirst).toHaveBeenCalledWith({
      where: { active: true },
      orderBy: { version: 'desc' },
    });
  });

  it('answers null when no version is active', async () => {
    const { dao } = await daoReturning(null);

    await expect(dao.findCurrent()).resolves.toBeNull();
  });

  it.each([
    [
      'the format of the simulated seed',
      [{ id: 'mood', text: 'Q', type: 'text' }],
    ],
    ['no questions', []],
    ['an object instead of a list', { q1: 'free text' }],
    ['ids and required only', [{ questionId: 'sq-1', required: true }]],
  ])('reads %s as a legacy version', async (_case, questions) => {
    const { dao } = await daoReturning(row({ questions }));

    await expect(dao.findCurrent()).resolves.toMatchObject({
      legacy: true,
      questions: [],
    });
  });

  it('reads a version without bands as having no scoring (bands null)', async () => {
    const { dao } = await daoReturning(row({ trendBands: null }));

    await expect(dao.findCurrent()).resolves.toMatchObject({
      trendBands: null,
    });
  });

  it.each([
    ['an unknown trend', [{ trend: 'GREAT', minimum: 1 }]],
    ['a missing minimum', [{ trend: 'POSITIVE' }]],
    ['an object instead of a list', { secret: 'free text' }],
  ])(
    'rejects bands with %s without copying them into the error',
    async (_case, trendBands) => {
      const { dao } = await daoReturning(row({ trendBands }));

      const failure = dao.findCurrent();
      await expect(failure).rejects.toThrow(InvalidSelfReportFormError);
      await expect(failure).rejects.not.toThrow(/free text/);
    },
  );

  it('stores the copy of the questions and reads it back unchanged', async () => {
    const create = vi.fn(({ data }: { data: object }) =>
      Promise.resolve({ ...row(), ...data, id: 'form-v2' }),
    );
    const tx = {
      selfReportForm: {
        aggregate: vi.fn().mockResolvedValue({ _max: { version: 1 } }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        create,
      },
    };
    const { dao } = await daoReturning(null);

    const created = await dao.create(
      { questions: form.questions, trendBands: form.trendBands },
      tx as unknown as Transaction,
    );

    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        version: 2,
        active: true,
        questions: storedQuestions,
      }),
    });
    expect(created.questions).toEqual(form.questions);
  });
});
