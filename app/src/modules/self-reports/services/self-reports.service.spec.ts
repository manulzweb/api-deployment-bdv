import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  optionId,
  studentUser,
  syntheticAnswers,
  syntheticBank,
  syntheticForm,
} from '../../../../test/fixtures/self-reports.js';
import {
  buildSelfReportServices,
  periodPage,
} from '../../../../test/support/self-report-testing-module.js';
import { adminUser } from '../../../../test/support/users.js';
import {
  BeneficiaryStatus,
  PeriodStatus,
} from '../../../common/enums/index.js';
import { toPage } from '../../../common/utils/to-page.js';
import type { AcademicPeriod } from '../../academic-periods/academic-periods.types.js';
import { FakeSelfReportBeneficiaryLookup } from '../../../../test/support/self-report-fakes.js';
import { InvalidSelfReportFormError } from '../dao/self-report-form.dao.js';
import { SELF_REPORT_SUBMITTED_EVENT } from '../self-reports.types.js';

const MARCH_NOW = new Date('2027-03-10T15:00:00.000Z');
const JUNE_NOW = new Date('2027-06-10T15:00:00.000Z');
const OUTSIDE_NOW = new Date('2027-05-10T15:00:00.000Z');

const period = (
  id: string,
  months: Array<[string, string]>,
): AcademicPeriod => ({
  id,
  code: id,
  status: PeriodStatus.OPEN,
  startDate: new Date('2027-01-01T05:00:00.000Z'),
  endDate: new Date('2027-12-31T04:59:59.999Z'),
  gradeDeadline: new Date('2027-12-01T04:59:59.999Z'),
  gradeCutoffWindows: [],
  selfReportWindows: months.map(([name, month]) => ({
    name,
    startDate: new Date(`2027-${month}-01T05:00:00.000Z`),
    endDate: new Date(`2027-${month}-28T04:59:59.999Z`),
  })),
  createdAt: new Date(),
  updatedAt: new Date(),
});

const student = studentUser('b1', 'ies-a');
const body = { formId: 'form-v1', answers: syntheticAnswers() };

describe('SelfReportsService', () => {
  let ctx: Awaited<ReturnType<typeof buildSelfReportServices>>;

  const setUp = async (
    overrides?: Parameters<typeof buildSelfReportServices>[0],
  ) => {
    ctx = await buildSelfReportServices(overrides);
    ctx.periods.findAll.mockResolvedValue(
      periodPage([
        period('p1', [
          ['March', '03'],
          ['June', '06'],
        ]),
      ]),
    );
    ctx.beneficiaries.beneficiaries.push(
      { id: 'b1', iesId: 'ies-a', status: BeneficiaryStatus.ACTIVE },
      { id: 'b2', iesId: 'ies-a', status: BeneficiaryStatus.ACTIVE },
      { id: 'b3', iesId: 'ies-a', status: BeneficiaryStatus.SUSPENDED },
    );
  };

  beforeEach(() => setUp());

  describe('identity', () => {
    it('only serves STUDENT accounts', async () => {
      await expect(
        ctx.selfReports.availability(adminUser, MARCH_NOW),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        ctx.selfReports.submit(adminUser, body, MARCH_NOW),
      ).rejects.toThrow(ForbiddenException);
    });

    it('answers 409 for a student account without an institution', async () => {
      await expect(
        ctx.selfReports.availability(studentUser('b1', null), MARCH_NOW),
      ).rejects.toThrow(ConflictException);
    });

    it('answers 404 when the account points to a missing beneficiary', async () => {
      await expect(
        ctx.selfReports.availability(
          studentUser('missing', 'ies-a'),
          MARCH_NOW,
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('looks the beneficiary up in the IES of the account, not in another one', async () => {
      await expect(
        ctx.selfReports.availability(studentUser('b1', 'ies-b'), MARCH_NOW),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('availability', () => {
    it('reads only OPEN periods', async () => {
      await ctx.selfReports.availability(student, MARCH_NOW);
      expect(ctx.periods.findAll).toHaveBeenCalledWith({
        page: 1,
        limit: 100,
        status: PeriodStatus.OPEN,
      });
    });

    it('reads every page of OPEN periods, so a later page still counts', async () => {
      const first = period('p1', [['June', '06']]);
      const second = period('p2', [['March', '03']]);
      ctx.periods.findAll
        .mockResolvedValueOnce(toPage([first], 2, { page: 1, limit: 1 }))
        .mockResolvedValueOnce(toPage([second], 2, { page: 2, limit: 1 }));

      await expect(
        ctx.selfReports.availability(student, MARCH_NOW),
      ).resolves.toMatchObject({ window: { periodId: 'p2' } });
      expect(ctx.periods.findAll).toHaveBeenCalledTimes(2);
    });

    it('reports a closed window without looking the beneficiary up', async () => {
      await expect(
        ctx.selfReports.availability(student, OUTSIDE_NOW),
      ).resolves.toEqual({
        status: 'NO_OPEN_WINDOW',
        window: null,
        form: null,
        submission: null,
      });
    });

    it('reports no window when no period is open', async () => {
      ctx.periods.findAll.mockResolvedValue(periodPage([]));
      await expect(
        ctx.selfReports.availability(student, MARCH_NOW),
      ).resolves.toMatchObject({
        status: 'NO_OPEN_WINDOW',
      });
    });

    it('is AVAILABLE in an open window, with the current form', async () => {
      await expect(
        ctx.selfReports.availability(student, MARCH_NOW),
      ).resolves.toMatchObject({
        status: 'AVAILABLE',
        window: { periodId: 'p1', windowName: 'March' },
        form: { id: 'form-v1', version: 1, legacy: false },
        submission: null,
      });
    });

    it('offers the newest active version', async () => {
      ctx.forms.versions.push(
        syntheticForm({
          id: 'form-v2',
          version: 2,
          questions: syntheticBank().slice(0, 1),
        }),
      );

      const availability = await ctx.selfReports.availability(
        student,
        MARCH_NOW,
      );

      expect(availability.form?.id).toBe('form-v2');
      expect(availability.form?.questions.map(({ id }) => id)).toEqual([
        'sq-1',
      ]);
    });

    it.each([
      ['no version is active', () => (ctx.forms.versions = [])],
      [
        'the version has no bands',
        () => (ctx.forms.versions = [syntheticForm({ trendBands: null })]),
      ],
      [
        'the version kept options without approved scores',
        () =>
          (ctx.forms.versions = [
            syntheticForm({ questions: syntheticBank({ scored: false }) }),
          ]),
      ],
      [
        'the version is in the old format',
        () =>
          (ctx.forms.versions = [
            syntheticForm({ legacy: true, questions: [] }),
          ]),
      ],
    ])('is FORM_NOT_READY when %s, never a default', async (_case, arrange) => {
      arrange();

      await expect(
        ctx.selfReports.availability(student, MARCH_NOW),
      ).resolves.toMatchObject({ status: 'FORM_NOT_READY', form: null });
    });

    it('returns the stored result once submitted', async () => {
      const report = await ctx.selfReports.submit(student, body, MARCH_NOW);

      await expect(
        ctx.selfReports.availability(student, MARCH_NOW),
      ).resolves.toEqual({
        status: 'ALREADY_SUBMITTED',
        window: expect.objectContaining({ windowName: 'March' }),
        form: null,
        submission: expect.objectContaining({
          id: report.id,
          trend: report.trend,
        }),
      });
    });

    it('is NOT_ELIGIBLE for a beneficiary status that cannot submit (provisional rule)', async () => {
      await expect(
        ctx.selfReports.availability(studentUser('b3', 'ies-a'), MARCH_NOW),
      ).resolves.toMatchObject({ status: 'NOT_ELIGIBLE' });
    });

    it('still shows the stored result when the status changed after submitting', async () => {
      const report = await ctx.selfReports.submit(student, body, MARCH_NOW);
      ctx.beneficiaries.beneficiaries[0] = {
        id: 'b1',
        iesId: 'ies-a',
        status: BeneficiaryStatus.SUSPENDED,
      };

      await expect(
        ctx.selfReports.availability(student, MARCH_NOW),
      ).resolves.toMatchObject({
        status: 'ALREADY_SUBMITTED',
        submission: { id: report.id },
      });
      await expect(
        ctx.selfReports.submit(student, body, MARCH_NOW),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('a stored form that cannot be read', () => {
    it('answers a generic 500, without the stored configuration', async () => {
      ctx.forms.failWith = new InvalidSelfReportFormError('form-v1');

      const failure = ctx.selfReports.availability(student, MARCH_NOW);
      await expect(failure).rejects.toThrow(InternalServerErrorException);
      await expect(failure).rejects.toThrow(
        'The stored self-report form could not be read.',
      );
    });

    it('does not hide other failures', async () => {
      ctx.forms.failWith = new Error('connection lost');

      await expect(
        ctx.selfReports.availability(student, MARCH_NOW),
      ).rejects.toThrow('connection lost');
    });
  });

  describe('beneficiary lookup integrity', () => {
    it.each([
      ['another beneficiary', { id: 'b2', iesId: 'ies-a' }],
      ['the same id in another IES', { id: 'b1', iesId: 'ies-b' }],
    ])(
      'fails closed with 404 when the lookup returns %s',
      async (_case, record) => {
        const lookup = new FakeSelfReportBeneficiaryLookup();
        lookup.find = () =>
          Promise.resolve({ ...record, status: BeneficiaryStatus.ACTIVE });
        await setUp({ beneficiaries: lookup });

        await expect(
          ctx.selfReports.availability(student, MARCH_NOW),
        ).rejects.toThrow(NotFoundException);
        await expect(
          ctx.selfReports.submit(student, body, MARCH_NOW),
        ).rejects.toThrow(NotFoundException);
        expect(ctx.reports.reports).toEqual([]);
      },
    );
  });

  describe('submit', () => {
    it('stores the report with the server identity, window, date and trend', async () => {
      const report = await ctx.selfReports.submit(student, body, MARCH_NOW);

      expect(report).toMatchObject({
        iesId: 'ies-a',
        beneficiaryId: 'b1',
        periodId: 'p1',
        windowName: 'March',
        formId: 'form-v1',
        // Synthetic scoring: 4 + 4 + 4 + 4 = 16 / 4 = 4.
        trend: 'VERY_POSITIVE',
        submittedAt: MARCH_NOW,
      });
    });

    it('stores one answer per question, an option or a text', async () => {
      const answers = [
        ...syntheticAnswers().filter(({ questionId }) => questionId !== 'sq-3'),
        { questionId: 'sq-3', optionId: optionId('sq-3', 'YES') },
        { questionId: 'sq-4', text: 'Tutoring' },
      ];

      const report = await ctx.selfReports.submit(
        student,
        { formId: 'form-v1', answers },
        MARCH_NOW,
      );

      expect(ctx.reports.reports[0]?.answers).toHaveLength(5);
      expect(report.answers).toContainEqual({
        questionId: 'sq-4',
        optionId: null,
        answerText: 'Tutoring',
      });
      // sq-3 YES is reversed (0): (4 + 4 + 0 + 4) / 4 = 3, POSITIVE.
      expect(report.trend).toBe('POSITIVE');
    });

    it('calculates the trend from the scores of the version', async () => {
      const report = await ctx.selfReports.submit(
        student,
        {
          formId: 'form-v1',
          answers: syntheticAnswers({
            frequency: 'RARELY',
            intensity: 'FAIR',
            reverse: 'ALWAYS',
          }),
        },
        MARCH_NOW,
      );

      // 1 + 1 + 4 (NO, reversed) + 0 (ALWAYS, reversed) = 6 / 4 = 1.5.
      expect(report.trend).toBe('NEUTRAL');
    });

    it('answers 409, not a default trend, when the scoring is incomplete', async () => {
      ctx.forms.versions = [
        syntheticForm({ questions: syntheticBank({ scored: false }) }),
      ];

      await expect(
        ctx.selfReports.submit(student, body, MARCH_NOW),
      ).rejects.toThrow('The self-report form is not ready');
      expect(ctx.reports.reports).toEqual([]);
      expect(ctx.events.events).toEqual([]);
    });

    it('audits in the same transaction without answers or trend', async () => {
      const report = await ctx.selfReports.submit(student, body, MARCH_NOW);

      expect(ctx.audit.entries).toEqual([
        {
          userId: student.id,
          action: 'CREATE',
          entity: 'self_reports',
          entityId: report.id,
          iesId: 'ies-a',
          studentId: 'b1',
          newValue: {
            periodId: 'p1',
            windowName: 'March',
            formId: 'form-v1',
            answerCount: 4,
          },
        },
      ]);
      expect(ctx.audit.transactions).toEqual([ctx.transactions.tx]);
    });

    it('opens the transaction in the schema of the student IES', async () => {
      await ctx.selfReports.submit(student, body, MARCH_NOW);

      expect(ctx.transactions.iesIds).toEqual(['ies-a']);
    });

    it('neither audits nor publishes when the transaction fails', async () => {
      ctx.transactions.failWith = new Error('connection lost');

      await expect(
        ctx.selfReports.submit(student, body, MARCH_NOW),
      ).rejects.toThrow('connection lost');
      expect(ctx.audit.entries).toEqual([]);
      expect(ctx.events.events).toEqual([]);
    });

    it('refreshes the risk of the period inside the same transaction', async () => {
      await setUp();
      const report = await ctx.selfReports.submit(student, body, MARCH_NOW);

      expect(ctx.risk.refresh).toHaveBeenCalledExactlyOnceWith(
        { iesId: 'ies-a', beneficiaryId: 'b1', periodId: report.periodId },
        expect.anything(),
      );
    });

    it('publishes one event with the trend and no answers', async () => {
      const report = await ctx.selfReports.submit(student, body, MARCH_NOW);

      expect(ctx.events.events).toEqual([
        {
          name: SELF_REPORT_SUBMITTED_EVENT,
          payload: {
            selfReportId: report.id,
            beneficiaryId: 'b1',
            iesId: 'ies-a',
            periodId: 'p1',
            windowName: 'March',
            trend: 'VERY_POSITIVE',
            submittedAt: MARCH_NOW,
          },
        },
      ]);
      expect(JSON.stringify(ctx.events.events)).not.toContain('sq-1');
    });

    it('blocks a second submission after a window rename', async () => {
      await ctx.selfReports.submit(student, body, MARCH_NOW);
      const previous = ctx.reports.reports[0];
      previous.windowName = 'Original name';
      await expect(
        ctx.selfReports.submit(student, body, MARCH_NOW),
      ).rejects.toThrow(ConflictException);
      expect(ctx.reports.reports).toHaveLength(1);
    });
    it('answers 409 to a second submission in the same window', async () => {
      await ctx.selfReports.submit(student, body, MARCH_NOW);

      await expect(
        ctx.selfReports.submit(student, body, MARCH_NOW),
      ).rejects.toThrow(ConflictException);
      expect(ctx.reports.reports).toHaveLength(1);
      expect(ctx.events.events).toHaveLength(1);
    });

    it('answers 409 when a concurrent submission wins the unique key', async () => {
      ctx.reports.beforeCreate = () => {
        ctx.reports.beforeCreate = null;
        ctx.reports.seed({
          id: 'winner',
          iesId: 'ies-a',
          beneficiaryId: 'b1',
          periodId: 'p1',
          windowName: 'March',
          formId: 'form-v1',
          trend: 'POSITIVE',
          submittedAt: MARCH_NOW,
        });
      };

      await expect(
        ctx.selfReports.submit(student, body, MARCH_NOW),
      ).rejects.toThrow(ConflictException);
      expect(ctx.audit.entries).toEqual([]);
      expect(ctx.events.events).toEqual([]);
    });

    it('does not turn other database errors into 409', async () => {
      const failure = new Error('connection lost');
      ctx.reports.failNextCreateWith = failure;

      await expect(
        ctx.selfReports.submit(student, body, MARCH_NOW),
      ).rejects.toBe(failure);
      expect(ctx.events.events).toEqual([]);
    });

    it('keeps the uniqueness by window even with another form version', async () => {
      await ctx.selfReports.submit(student, body, MARCH_NOW);
      ctx.forms.versions = [syntheticForm({ id: 'form-v2', version: 2 })];

      await expect(
        ctx.selfReports.submit(
          student,
          { ...body, formId: 'form-v2' },
          MARCH_NOW,
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('accepts the same student in another window and in another period', async () => {
      await ctx.selfReports.submit(student, body, MARCH_NOW);
      await expect(
        ctx.selfReports.submit(student, body, JUNE_NOW),
      ).resolves.toMatchObject({
        windowName: 'June',
      });

      ctx.periods.findAll.mockResolvedValue(
        periodPage([period('p2', [['March', '03']])]),
      );
      await expect(
        ctx.selfReports.submit(student, body, MARCH_NOW),
      ).resolves.toMatchObject({
        periodId: 'p2',
        windowName: 'March',
      });
      expect(ctx.reports.reports).toHaveLength(3);
    });

    it('accepts another student in the same window', async () => {
      await ctx.selfReports.submit(student, body, MARCH_NOW);
      await expect(
        ctx.selfReports.submit(studentUser('b2', 'ies-a'), body, MARCH_NOW),
      ).resolves.toMatchObject({ beneficiaryId: 'b2' });
    });

    it.each([
      ['outside the windows', OUTSIDE_NOW, body],
      [
        'with answers to a replaced form version',
        MARCH_NOW,
        { ...body, formId: 'form-v0' },
      ],
    ])('answers 409 %s and stores nothing', async (_case, now, dto) => {
      await expect(ctx.selfReports.submit(student, dto, now)).rejects.toThrow(
        ConflictException,
      );
      expect(ctx.reports.reports).toEqual([]);
    });

    it('answers 400 to answers that do not fit the form and stores nothing', async () => {
      await expect(
        ctx.selfReports.submit(
          student,
          {
            formId: 'form-v1',
            answers: [{ questionId: 'sq-1', optionId: 'sq-2-a-lot' }],
          },
          MARCH_NOW,
        ),
      ).rejects.toThrow(BadRequestException);
      expect(ctx.reports.reports).toEqual([]);
    });

    it('answers 409 to a beneficiary status that cannot submit (provisional rule)', async () => {
      await expect(
        ctx.selfReports.submit(studentUser('b3', 'ies-a'), body, MARCH_NOW),
      ).rejects.toThrow(ConflictException);
      expect(ctx.reports.reports).toEqual([]);
    });

    it('lets a failed event surface after the report is stored', async () => {
      const failure = new Error('broker down');
      ctx.events.publish = () => Promise.reject(failure);

      await expect(
        ctx.selfReports.submit(student, body, MARCH_NOW),
      ).rejects.toBe(failure);
      // Documented gap: the report and its audit entry are stored, the
      // client gets an error and a retry answers 409 (delivery policy pending).
      expect(ctx.reports.reports).toHaveLength(1);
      expect(ctx.audit.entries).toHaveLength(1);
      await expect(
        ctx.selfReports.submit(student, body, MARCH_NOW),
      ).rejects.toThrow(ConflictException);
    });
  });
});
