import {
  ConflictException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  studentUser,
  supervisorUser,
  syntheticAnswers,
} from '../../../../test/fixtures/self-reports.js';
import { buildSelfReportServices } from '../../../../test/support/self-report-testing-module.js';
import { adminUser, operatorOf } from '../../../../test/support/users.js';
import type { SelfReport } from '../self-reports.types.js';

const report = (
  id: string,
  beneficiaryId: string,
  iesId: string,
  day: string,
): SelfReport => ({
  id,
  iesId,
  beneficiaryId,
  periodId: 'p1',
  windowName: 'March',
  formId: 'form-v1',
  answers: syntheticAnswers(),
  trend: 'NEUTRAL',
  submittedAt: new Date(`2027-03-${day}T15:00:00.000Z`),
});

const ids = (page: { data: Array<{ id: string }> }) =>
  page.data.map(({ id }) => id);
const firstPage = { page: 1, limit: 20 };

describe('SelfReportQueryService', () => {
  let ctx: Awaited<ReturnType<typeof buildSelfReportServices>>;

  beforeEach(async () => {
    ctx = await buildSelfReportServices();
    ctx.reports.reports.push(
      report('r1', 'b1', 'ies-a', '05'),
      report('r2', 'b2', 'ies-a', '10'),
      report('r3', 'b3', 'ies-b', '15'),
    );
    ctx.reports.profiles.set('b1', {
      documentNumber: '111',
      fullName: 'A',
      programId: 'prog-1',
    });
    ctx.reports.profiles.set('b2', {
      documentNumber: '222',
      fullName: 'B',
      programId: 'prog-2',
    });
    ctx.reports.profiles.set('b3', {
      documentNumber: '333',
      fullName: 'C',
      programId: 'prog-1',
    });
  });

  describe('findAll', () => {
    it('gives the Secretariat every IES, newest first', async () => {
      expect(ids(await ctx.queries.findAll(firstPage, adminUser))).toEqual([
        'r3',
        'r2',
        'r1',
      ]);
      expect(ids(await ctx.queries.findAll(firstPage, supervisorUser))).toEqual(
        ['r3', 'r2', 'r1'],
      );
    });

    it('limits an operator to its IES whatever the filters say', async () => {
      const operator = operatorOf('ies-a');

      expect(ids(await ctx.queries.findAll(firstPage, operator))).toEqual([
        'r2',
        'r1',
      ]);
      expect(
        ids(
          await ctx.queries.findAll(
            { ...firstPage, documentNumber: '333' },
            operator,
          ),
        ),
      ).toEqual([]);
    });

    it('gives an empty page when the operator filters another IES', async () => {
      await expect(
        ctx.queries.findAll(
          { ...firstPage, iesId: 'ies-b' },
          operatorOf('ies-a'),
        ),
      ).resolves.toEqual({
        data: [],
        meta: {
          page: 1,
          limit: 20,
          total: 0,
          totalPages: 0,
          hasNext: false,
          hasPrev: false,
        },
      });
    });

    it('limits a student to its own reports', async () => {
      expect(
        ids(await ctx.queries.findAll(firstPage, studentUser('b1', 'ies-a'))),
      ).toEqual(['r1']);
      expect(
        ids(
          await ctx.queries.findAll(
            { ...firstPage, documentNumber: '222' },
            studentUser('b1', 'ies-a'),
          ),
        ),
      ).toEqual([]);
    });

    it.each([
      ['document', { documentNumber: '222' }, ['r2']],
      ['IES', { iesId: 'ies-b' }, ['r3']],
      ['program', { programId: 'prog-1' }, ['r3', 'r1']],
      [
        'date range',
        {
          dateFrom: new Date('2027-03-06T00:00:00Z'),
          dateTo: new Date('2027-03-12T00:00:00Z'),
        },
        ['r2'],
      ],
    ])('filters by %s', async (_name, filters, expected) => {
      expect(
        ids(await ctx.queries.findAll({ ...firstPage, ...filters }, adminUser)),
      ).toEqual(expected);
    });

    it('paginates the IES together', async () => {
      const second = await ctx.queries.findAll(
        { page: 2, limit: 2 },
        adminUser,
      );
      expect(ids(second)).toEqual(['r1']);
      expect(second.meta).toEqual({
        page: 2,
        limit: 2,
        total: 3,
        totalPages: 2,
        hasNext: false,
        hasPrev: true,
      });

      const beyond = await ctx.queries.findAll(
        { page: 3, limit: 2 },
        adminUser,
      );
      expect(beyond.data).toEqual([]);
      expect(beyond.meta.total).toBe(3);
    });
  });

  describe('findOne', () => {
    it('answers a generic 500 when the stored answers cannot be read', async () => {
      ctx.reports.unreadableIds.add('r1');

      const failure = ctx.queries.findOne('r1', adminUser);
      await expect(failure).rejects.toThrow(InternalServerErrorException);
      await expect(failure).rejects.toThrow(
        'The stored self-report could not be read.',
      );
    });

    it('returns the report inside the scope', async () => {
      await expect(ctx.queries.findOne('r1', adminUser)).resolves.toMatchObject(
        { id: 'r1' },
      );
      await expect(
        ctx.queries.findOne('r1', operatorOf('ies-a')),
      ).resolves.toMatchObject({ id: 'r1' });
      await expect(
        ctx.queries.findOne('r1', studentUser('b1', 'ies-a')),
      ).resolves.toMatchObject({
        id: 'r1',
      });
    });

    it.each([
      ['a missing report', 'missing', adminUser],
      ['a report of another IES', 'r3', operatorOf('ies-a')],
      ['a report of another student', 'r2', studentUser('b1', 'ies-a')],
    ])('answers 404 for %s', async (_case, id, user) => {
      await expect(ctx.queries.findOne(id, user)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('student institutional isolation', () => {
    const mismatched = studentUser('b1', 'ies-b');

    it('sends the student id and its IES to the DAO', async () => {
      const findAll = vi.spyOn(ctx.reports, 'findAll');

      await ctx.queries.findAll(firstPage, studentUser('b1', 'ies-a'));

      expect(findAll).toHaveBeenCalledWith(
        expect.objectContaining({ beneficiaryId: 'b1', iesId: 'ies-a' }),
      );
    });

    it('does not show a report of the same id in another IES', async () => {
      expect(ids(await ctx.queries.findAll(firstPage, mismatched))).toEqual([]);
      await expect(ctx.queries.findOne('r1', mismatched)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('gives an empty page when the student filters another IES', async () => {
      const findAll = vi.spyOn(ctx.reports, 'findAll');

      await expect(
        ctx.queries.findAll(
          { ...firstPage, iesId: 'ies-b' },
          studentUser('b1', 'ies-a'),
        ),
      ).resolves.toMatchObject({ data: [], meta: { total: 0 } });
      expect(findAll).not.toHaveBeenCalled();
    });

    it('answers 409 to a student account without an IES', async () => {
      await expect(
        ctx.queries.findAll(firstPage, studentUser('b1', null)),
      ).rejects.toThrow(ConflictException);
      await expect(
        ctx.queries.findOne('r1', studentUser('b1', null)),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('answer privacy (provisional, fail-closed)', () => {
    it('gives the student its own answers', async () => {
      await expect(
        ctx.queries.findOne('r1', studentUser('b1', 'ies-a')),
      ).resolves.toMatchObject({ answers: syntheticAnswers() });
    });

    it.each([
      ['an operator of the IES', operatorOf('ies-a')],
      ['an administrator', adminUser],
      ['a supervisor', supervisorUser],
    ])(
      'withholds the answers from %s and keeps the trend',
      async (_case, user) => {
        await expect(ctx.queries.findOne('r1', user)).resolves.toMatchObject({
          id: 'r1',
          trend: 'NEUTRAL',
          answers: null,
        });
      },
    );
  });
});
