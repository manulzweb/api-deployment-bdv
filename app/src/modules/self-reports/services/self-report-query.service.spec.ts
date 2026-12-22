import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  studentUser,
  supervisorUser,
  syntheticBank,
  syntheticForm,
} from '../../../../test/fixtures/self-reports.js';
import { InvalidSelfReportFormError } from '../dao/self-report-form.dao.js';
import { buildSelfReportServices } from '../../../../test/support/self-report-testing-module.js';
import { adminUser, operatorOf } from '../../../../test/support/users.js';
import type { SelfReport, SelfReportAnswer } from '../self-reports.types.js';

const ANSWERS: SelfReportAnswer[] = [
  { questionId: 'sq-1', optionId: 'sq-1-always', answerText: null },
  { questionId: 'sq-3', optionId: 'sq-3-yes', answerText: null },
  { questionId: 'sq-4', optionId: null, answerText: 'Tutoring' },
];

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
  trend: 'NEUTRAL',
  submittedAt: new Date(`2027-03-${day}T15:00:00.000Z`),
});

const ids = (page: { data: Array<{ id: string }> }) =>
  page.data.map(({ id }) => id);
const firstPage = { page: 1, limit: 20 };
const SUMMARY = { format: 'SUMMARY' as const };

describe('SelfReportQueryService', () => {
  let ctx: Awaited<ReturnType<typeof buildSelfReportServices>>;

  beforeEach(async () => {
    ctx = await buildSelfReportServices();
    ctx.reports.seed({
      ...report('r1', 'b1', 'ies-a', '05'),
      answers: ANSWERS,
    });
    ctx.reports.seed(report('r2', 'b2', 'ies-a', '10'));
    ctx.reports.seed(report('r3', 'b3', 'ies-b', '15'));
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
      [
        'all five filters together',
        {
          dateFrom: new Date('2027-03-01T00:00:00Z'),
          dateTo: new Date('2027-03-31T00:00:00Z'),
          documentNumber: '111',
          iesId: 'ies-a',
          programId: 'prog-1',
        },
        ['r1'],
      ],
      ['a program of another IES', { iesId: 'ies-a', programId: 'prog-x' }, []],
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
      await expect(
        ctx.queries.findOne('missing', studentUser('b1', null)),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('answers and questions of the detail', () => {
    it('gives the administrator the questions of the version and the answers', async () => {
      const view = await ctx.queries.findOne('r1', adminUser);

      expect(view.answers).toEqual(ANSWERS);
      expect(view.legacyAnswers).toBe(false);
      expect(view.form).toMatchObject({ id: 'form-v1', version: 1 });
      expect(view.form?.questions.map(({ id }) => id)).toEqual([
        'sq-1',
        'sq-2',
        'sq-3',
        'sq-4',
        'sq-5',
      ]);
      expect(view).toMatchObject({
        documentNumber: '111',
        fullName: 'A',
        programId: 'prog-1',
        showScores: true,
      });
    });

    it('shows the version as it was published, even after the bank changed', async () => {
      ctx.questions.bank = ctx.questions.bank.map((question) => ({
        ...question,
        text: 'Changed later',
        options: question.options.map((option) => ({ ...option, score: 0 })),
      }));

      const view = await ctx.queries.findOne('r1', adminUser);

      expect(view.form?.questions).toEqual(syntheticForm().questions);
    });

    it('reads the version the report answered, not the active one', async () => {
      ctx.forms.versions.splice(0, 1, syntheticForm({ active: false }));
      ctx.forms.versions.push(
        syntheticForm({
          id: 'form-v2',
          version: 2,
          questions: syntheticBank().slice(0, 1),
        }),
      );

      await expect(ctx.queries.findOne('r1', adminUser)).resolves.toMatchObject(
        { form: { id: 'form-v1', version: 1 } },
      );
    });

    it('marks a report of the old format, whose answers are not itemized', async () => {
      ctx.reports.seed({
        ...report('legacy', 'b1', 'ies-a', '01'),
        legacyAnswers: true,
      });

      await expect(
        ctx.queries.findOne('legacy', adminUser),
      ).resolves.toMatchObject({ legacyAnswers: true, answers: [] });
    });

    it('gives the student its own answers without the scoring (provisional)', async () => {
      await expect(
        ctx.queries.findOne('r1', studentUser('b1', 'ies-a')),
      ).resolves.toMatchObject({ answers: ANSWERS, showScores: false });
    });

    it.each([
      ['an operator of the IES', operatorOf('ies-a')],
      ['a supervisor', supervisorUser],
    ])(
      'withholds answers and questions from %s, keeping the trend',
      async (_case, user) => {
        const findById = vi.spyOn(ctx.forms, 'findById');

        await expect(ctx.queries.findOne('r1', user)).resolves.toMatchObject({
          id: 'r1',
          trend: 'NEUTRAL',
          answers: null,
          form: null,
          showScores: false,
        });
        expect(findById).not.toHaveBeenCalled();
      },
    );

    it('answers a generic 500 when the answered version is malformed or gone', async () => {
      ctx.forms.failWith = new InvalidSelfReportFormError('form-v1');
      await expect(ctx.queries.findOne('r1', adminUser)).rejects.toThrow(
        InternalServerErrorException,
      );

      ctx.forms.failWith = null;
      ctx.forms.versions.length = 0;
      await expect(ctx.queries.findOne('r1', adminUser)).rejects.toThrow(
        'The stored self-report could not be read.',
      );
    });
  });

  describe('findAllForExport', () => {
    it('takes every match inside the scope, without pages', async () => {
      const rows = await ctx.queries.findAllForExport(SUMMARY, adminUser);
      expect(rows.map(({ id }) => id)).toEqual(['r3', 'r2', 'r1']);
      expect(rows[0]).not.toHaveProperty('answers');
    });

    it('applies the filters and the operator scope', async () => {
      const operator = operatorOf('ies-a');

      expect(
        (await ctx.queries.findAllForExport(SUMMARY, operator)).map(
          ({ id }) => id,
        ),
      ).toEqual(['r2', 'r1']);
      await expect(
        ctx.queries.findAllForExport({ ...SUMMARY, iesId: 'ies-b' }, operator),
      ).resolves.toEqual([]);
      expect(
        (
          await ctx.queries.findAllForExport(
            { ...SUMMARY, programId: 'prog-1' },
            adminUser,
          )
        ).map(({ id }) => id),
      ).toEqual(['r3', 'r1']);
    });

    it('answers 400 when the export would exceed its row limit', async () => {
      vi.spyOn(ctx.reports, 'findAll').mockResolvedValue({
        data: [],
        total: 10_001,
      });

      await expect(
        ctx.queries.findAllForExport(SUMMARY, adminUser),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
