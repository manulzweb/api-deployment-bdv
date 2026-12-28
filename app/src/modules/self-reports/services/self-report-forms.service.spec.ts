import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildSelfReportServices } from '../../../../test/support/self-report-testing-module.js';
import {
  syntheticBands,
  syntheticBank,
  syntheticOptionScores,
} from '../../../../test/fixtures/self-reports.js';
import { adminUser } from '../../../../test/support/users.js';
import { ConcurrentSelfReportFormError } from '../dao/self-report-form.dao.js';
import { isScoringComplete } from '../rules/trend-scoring.js';

describe('SelfReportFormsService', () => {
  let ctx: Awaited<ReturnType<typeof buildSelfReportServices>>;

  beforeEach(async () => {
    ctx = await buildSelfReportServices();
  });

  describe('question bank', () => {
    it('pages the bank in display order', async () => {
      const page = await ctx.formsService.findQuestions({ page: 1, limit: 2 });

      expect(page.data.map(({ id }) => id)).toEqual(['sq-1', 'sq-2']);
      expect(page.meta).toMatchObject({ total: 5, hasNext: true });
    });

    it('answers 404 for a question that is not in the bank', async () => {
      await expect(ctx.formsService.findQuestion('nope')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('createForm', () => {
    it('saves a new active version with the subset, keeping the old one', async () => {
      const form = await ctx.formsService.createForm(
        { questionIds: ['sq-5', 'sq-1'] },
        adminUser,
      );

      expect(form).toMatchObject({ version: 2, active: true, legacy: false });
      expect(form.questions.map(({ id }) => id)).toEqual(['sq-1', 'sq-5']);
      expect(ctx.forms.versions).toHaveLength(2);
      expect(
        ctx.forms.versions.find(({ version }) => version === 1),
      ).toMatchObject({ active: false });
      expect(
        ctx.forms.versions
          .find(({ version }) => version === 1)
          ?.questions.map(({ id }) => id),
      ).toContain('sq-2');
    });

    it('keeps the copy it was published with when the bank changes later', async () => {
      const published = await ctx.formsService.createForm(
        { questionIds: ['sq-1'] },
        adminUser,
      );
      const [bankQuestion] = ctx.questions.bank;
      if (!bankQuestion) throw new Error('The synthetic bank is empty.');
      ctx.questions.bank[0] = {
        ...bankQuestion,
        text: 'Changed later',
        options: bankQuestion.options.map((option) => ({
          ...option,
          score: 0,
        })),
      };

      const later = await ctx.formsService.findForm(published.id);

      expect(later.questions).toEqual(published.questions);
      expect(later.questions[0]?.text).not.toBe('Changed later');
    });

    it('copies the scores the bank has when it is published', async () => {
      const form = await ctx.formsService.createForm(
        { questionIds: ['sq-1'] },
        adminUser,
      );

      expect(form.questions[0]?.options.map(({ score }) => score)).toEqual(
        ctx.questions.bank[0]?.options.map(({ score }) => score),
      );
    });

    it('keeps the bands of the version it replaces', async () => {
      const previous = ctx.forms.versions[0]?.trendBands;

      const form = await ctx.formsService.createForm(
        { questionIds: ['sq-1'] },
        adminUser,
      );

      expect(form.trendBands).toEqual(previous);
    });

    it('saves a version without bands when there is no previous scoring', async () => {
      ctx.forms.versions = [];

      const form = await ctx.formsService.createForm(
        { questionIds: ['sq-1'] },
        adminUser,
      );

      expect(form).toMatchObject({ version: 1, trendBands: null });
    });

    it('audits the change in the same transaction, without texts', async () => {
      const form = await ctx.formsService.createForm(
        { questionIds: ['sq-1', 'sq-2'] },
        adminUser,
      );

      expect(ctx.audit.entries).toEqual([
        {
          userId: adminUser.id,
          action: 'CREATE',
          entity: 'self_report_forms',
          entityId: form.id,
          oldValue: { formId: 'form-v1', version: 1 },
          newValue: { version: 2, questionIds: ['sq-1', 'sq-2'] },
        },
      ]);
      expect(ctx.audit.transactions).toEqual([ctx.publicTransactions.tx]);
    });

    it.each([
      ['an unknown question', ['sq-1', 'srq-99']],
      ['a conditional question without its parent', ['sq-4']],
    ])('answers 400 for %s and saves nothing', async (_case, questionIds) => {
      await expect(
        ctx.formsService.createForm({ questionIds }, adminUser),
      ).rejects.toThrow(BadRequestException);
      expect(ctx.forms.versions).toHaveLength(1);
      expect(ctx.audit.entries).toEqual([]);
    });

    describe('with the scoring', () => {
      const questionIds = ['sq-1', 'sq-3'];
      const scoring = () => ({
        optionScores: syntheticOptionScores(),
        trendBands: syntheticBands(),
      });

      // A new installation: the bank has no scores and no version has bands.
      beforeEach(() => {
        ctx.questions.bank = syntheticBank({ scored: false });
        ctx.forms.versions = [];
      });

      it('publishes a version that can be answered', async () => {
        const form = await ctx.formsService.createForm(
          { questionIds, scoring: scoring() },
          adminUser,
        );

        expect(isScoringComplete(form)).toBe(true);
        expect(form.trendBands).toEqual(syntheticBands());
        expect(ctx.audit.entries).toMatchObject([
          { newValue: { questionIds, scoring: scoring() } },
        ]);
      });

      it('leaves the scores in the bank for the next version', async () => {
        await ctx.formsService.createForm(
          { questionIds, scoring: scoring() },
          adminUser,
        );

        const next = await ctx.formsService.createForm(
          { questionIds: ['sq-5'] },
          adminUser,
        );

        expect(isScoringComplete(next)).toBe(true);
      });

      it.each([
        [
          'an enabled option without a score',
          { ...scoring(), optionScores: [] },
        ],
        [
          'an unknown option',
          {
            ...scoring(),
            optionScores: [
              ...syntheticOptionScores(),
              { optionId: 'nope', score: 1 },
            ],
          },
        ],
        [
          'bands out of order',
          { ...scoring(), trendBands: syntheticBands().reverse() },
        ],
        [
          'a repeated trend',
          {
            ...scoring(),
            trendBands: [
              { trend: 'NEUTRAL' as const, minimum: 0 },
              { trend: 'NEUTRAL' as const, minimum: 2 },
            ],
          },
        ],
        [
          'averages below the lowest band',
          {
            ...scoring(),
            trendBands: [{ trend: 'NEUTRAL' as const, minimum: 1 }],
          },
        ],
      ])('answers 400 for %s and changes nothing', async (_case, invalid) => {
        await expect(
          ctx.formsService.createForm(
            { questionIds, scoring: invalid },
            adminUser,
          ),
        ).rejects.toThrow(BadRequestException);

        expect(ctx.questions.bank).toEqual(syntheticBank({ scored: false }));
        expect(ctx.forms.versions).toEqual([]);
        expect(ctx.audit.entries).toEqual([]);
      });
    });

    it('answers 409 when another version was saved at the same time', async () => {
      ctx.forms.failNextCreateWith = new ConcurrentSelfReportFormError();

      await expect(
        ctx.formsService.createForm({ questionIds: ['sq-1'] }, adminUser),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('versions', () => {
    it('lists the versions newest first and filters the active one', async () => {
      await ctx.formsService.createForm({ questionIds: ['sq-1'] }, adminUser);

      const all = await ctx.formsService.findForms({ page: 1, limit: 20 });
      const active = await ctx.formsService.findForms({
        page: 1,
        limit: 20,
        active: true,
      });

      expect(all.data.map(({ version }) => version)).toEqual([2, 1]);
      expect(active.data.map(({ version }) => version)).toEqual([2]);
    });

    it('answers 404 for a version that does not exist', async () => {
      await expect(ctx.formsService.findForm('nope')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
