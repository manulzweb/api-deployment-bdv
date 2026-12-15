import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
  NotFoundException,
  NotImplementedException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  studentUser,
  syntheticAnswers,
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
import { PendingSelfReportBeneficiaryLookup } from '../beneficiary-lookup.js';
import { InvalidSelfReportFormError } from '../dao/self-report-form.dao.js';
import { PendingSelfReportTrendCalculator } from '../trend-calculator.js';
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
    ctx.forms.forms = [syntheticForm()];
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

    it('is AVAILABLE in an open window before submitting', async () => {
      await expect(
        ctx.selfReports.availability(student, MARCH_NOW),
      ).resolves.toMatchObject({
        status: 'AVAILABLE',
        window: { periodId: 'p1', windowName: 'March' },
        submission: null,
      });
    });

    it('returns the stored result once submitted', async () => {
      const report = await ctx.selfReports.submit(student, body, MARCH_NOW);

      await expect(
        ctx.selfReports.availability(student, MARCH_NOW),
      ).resolves.toEqual({
        status: 'ALREADY_SUBMITTED',
        window: expect.objectContaining({ windowName: 'March' }),
        submission: report,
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
        submission: report,
      });
      await expect(
        ctx.selfReports.submit(student, body, MARCH_NOW),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('currentForm', () => {
    it('returns the active form with the open window', async () => {
      await expect(
        ctx.selfReports.currentForm(student, MARCH_NOW),
      ).resolves.toEqual({
        form: syntheticForm(),
        window: expect.objectContaining({ windowName: 'March' }),
      });
    });

    it('answers 409 outside the windows', async () => {
      await expect(
        ctx.selfReports.currentForm(student, OUTSIDE_NOW),
      ).rejects.toThrow(ConflictException);
    });

    it('answers 409 to an ineligible beneficiary (provisional rule)', async () => {
      await expect(
        ctx.selfReports.currentForm(studentUser('b3', 'ies-a'), MARCH_NOW),
      ).rejects.toThrow(ConflictException);
    });

    it('answers 404 when the student record is missing', async () => {
      await expect(
        ctx.selfReports.currentForm(studentUser('missing', 'ies-a'), MARCH_NOW),
      ).rejects.toThrow(NotFoundException);
    });

    it('answers 409 once the window was answered', async () => {
      await ctx.selfReports.submit(student, body, MARCH_NOW);

      await expect(
        ctx.selfReports.currentForm(student, MARCH_NOW),
      ).rejects.toThrow(ConflictException);
    });

    it('answers 409, without the stored questions, when the active form is malformed', async () => {
      ctx.forms.failWith = new InvalidSelfReportFormError('form-v1');

      const failure = ctx.selfReports.currentForm(student, MARCH_NOW);
      await expect(failure).rejects.toThrow(ConflictException);
      await expect(failure).rejects.toThrow(
        'The active self-report form is not valid.',
      );
    });

    it('does not turn other form failures into 409', async () => {
      ctx.forms.failWith = new Error('connection lost');

      await expect(
        ctx.selfReports.currentForm(student, MARCH_NOW),
      ).rejects.toThrow('connection lost');
    });

    it('answers 501 while the beneficiary lookup is missing', async () => {
      await setUp({ beneficiaries: new PendingSelfReportBeneficiaryLookup() });

      await expect(
        ctx.selfReports.currentForm(student, MARCH_NOW),
      ).rejects.toThrow(NotImplementedException);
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

  describe('stored answers in an unknown format', () => {
    const storeUnreadable = async () => {
      const report = await ctx.selfReports.submit(student, body, MARCH_NOW);
      ctx.reports.unreadableIds.add(report.id);
    };

    it('answers a generic 500 on availability', async () => {
      await storeUnreadable();

      await expect(
        ctx.selfReports.availability(student, MARCH_NOW),
      ).rejects.toThrow(InternalServerErrorException);
    });

    it('still counts the report, so the window is not answered twice', async () => {
      await storeUnreadable();

      await expect(
        ctx.selfReports.submit(student, body, MARCH_NOW),
      ).rejects.toThrow(ConflictException);
      expect(ctx.reports.reports).toHaveLength(1);
    });
  });

  describe('submit', () => {
    it('stores the report with the server identity, window, date and trend', async () => {
      ctx.trends.trend = 'VERY_POSITIVE';

      const report = await ctx.selfReports.submit(student, body, MARCH_NOW);

      expect(report).toMatchObject({
        iesId: 'ies-a',
        beneficiaryId: 'b1',
        periodId: 'p1',
        windowName: 'March',
        formId: 'form-v1',
        answers: body.answers,
        trend: 'VERY_POSITIVE',
        submittedAt: MARCH_NOW,
      });
      expect(ctx.trends.calls).toEqual([body.answers]);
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
          newValue: { periodId: 'p1', windowName: 'March', formId: 'form-v1' },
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

    it('publishes one event with the trend and no answers', async () => {
      ctx.trends.trend = 'ON_ALERT';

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
            trend: 'ON_ALERT',
            submittedAt: MARCH_NOW,
          },
        },
      ]);
    });

    it('answers 409 to a second submission in the same window', async () => {
      await ctx.selfReports.submit(student, body, MARCH_NOW);

      await expect(
        ctx.selfReports.submit(student, body, MARCH_NOW),
      ).rejects.toThrow(ConflictException);
      expect(ctx.reports.reports).toHaveLength(1);
      expect(ctx.trends.calls).toHaveLength(1);
      expect(ctx.events.events).toHaveLength(1);
    });

    it('answers 409 when a concurrent submission wins the unique key', async () => {
      ctx.reports.beforeCreate = () => {
        ctx.reports.beforeCreate = null;
        ctx.reports.reports.push({
          id: 'winner',
          iesId: 'ies-a',
          beneficiaryId: 'b1',
          periodId: 'p1',
          windowName: 'March',
          formId: 'form-v1',
          answers: body.answers,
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
      ctx.forms.forms = [syntheticForm({ id: 'form-v2', version: 2 })];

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
            answers: [{ questionId: 'q-emoji', value: 'NEVER' }],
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

  describe('with the pending adapters bound in production', () => {
    it('answers 501 when the trend formula is missing and stores nothing', async () => {
      await setUp({ trends: new PendingSelfReportTrendCalculator() });

      await expect(
        ctx.selfReports.submit(student, body, MARCH_NOW),
      ).rejects.toThrow(NotImplementedException);
      expect(ctx.reports.reports).toEqual([]);
      expect(ctx.events.events).toEqual([]);
    });

    it('answers 501 when the beneficiary lookup is missing', async () => {
      await setUp({ beneficiaries: new PendingSelfReportBeneficiaryLookup() });

      await expect(
        ctx.selfReports.availability(student, MARCH_NOW),
      ).rejects.toThrow(NotImplementedException);
      await expect(
        ctx.selfReports.submit(student, body, MARCH_NOW),
      ).rejects.toThrow(NotImplementedException);
    });

    it('still reports a closed window without any pending adapter', async () => {
      await setUp({
        beneficiaries: new PendingSelfReportBeneficiaryLookup(),
      });

      await expect(
        ctx.selfReports.availability(student, OUTSIDE_NOW),
      ).resolves.toMatchObject({
        status: 'NO_OPEN_WINDOW',
      });
    });
  });
});
