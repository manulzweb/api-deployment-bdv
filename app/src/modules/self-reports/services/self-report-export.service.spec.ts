import { ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  studentUser,
  supervisorUser,
} from '../../../../test/fixtures/self-reports.js';
import { buildSelfReportServices } from '../../../../test/support/self-report-testing-module.js';
import { adminUser, operatorOf } from '../../../../test/support/users.js';
import type { SelfReportExportQueryDto } from '../dto/self-report-query.dto.js';

const SUMMARY: SelfReportExportQueryDto = { format: 'SUMMARY' };
const DETAILED: SelfReportExportQueryDto = { format: 'DETAILED' };

describe('SelfReportExportService', () => {
  let ctx: Awaited<ReturnType<typeof buildSelfReportServices>>;

  beforeEach(async () => {
    ctx = await buildSelfReportServices();
    for (const [id, documentNumber] of [
      ['b1', '111'],
      ['b2', '222'],
    ] as const) {
      ctx.reports.profiles.set(id, {
        documentNumber,
        fullName: 'Synthetic',
        programId: 'prog-1',
      });
    }
    const base = {
      periodId: 'p1',
      windowName: 'March',
      formId: 'form-v1',
      trend: 'NEUTRAL' as const,
      submittedAt: new Date('2027-03-10T15:00:00.000Z'),
    };
    ctx.reports.seed({
      ...base,
      id: 'r1',
      iesId: 'ies-a',
      beneficiaryId: 'b1',
      answers: [
        { questionId: 'sq-1', optionId: 'sq-1-always', answerText: null },
      ],
    });
    ctx.reports.seed({
      ...base,
      id: 'r2',
      iesId: 'ies-b',
      beneficiaryId: 'b2',
    });
  });

  it('exports the summary without reading answers or forms', async () => {
    const result = await ctx.exports.export(SUMMARY, supervisorUser);

    expect(result.rows.map(({ id }) => id).sort()).toEqual(['r1', 'r2']);
    expect(result.answers.size).toBe(0);
    expect(result.forms.size).toBe(0);
    expect(ctx.reports.answerReads).toBe(0);
  });

  it('adds the answers and versions for the administrator, in one read', async () => {
    const result = await ctx.exports.export(DETAILED, adminUser);

    expect(result.answers.get('r1')).toHaveLength(1);
    expect([...result.forms.keys()]).toEqual(['form-v1']);
    expect(ctx.reports.answerReads).toBe(1);
  });

  it.each([
    ['an operator', operatorOf('ies-a')],
    ['a supervisor', supervisorUser],
    ['a student', studentUser('b1', 'ies-a')],
  ])(
    'refuses the DETAILED export to %s, without auditing',
    async (_c, user) => {
      await expect(ctx.exports.export(DETAILED, user)).rejects.toThrow(
        ForbiddenException,
      );
      expect(ctx.audit.entries).toEqual([]);
    },
  );

  it('keeps the operator inside its IES', async () => {
    const result = await ctx.exports.export(SUMMARY, operatorOf('ies-a'));

    expect(result.rows.map(({ id }) => id)).toEqual(['r1']);
  });

  it('audits each export with its format, filters and row count, not the rows', async () => {
    await ctx.exports.export(
      {
        format: 'SUMMARY',
        dateFrom: new Date('2027-03-01T05:00:00.000Z'),
        documentNumber: '111',
      },
      adminUser,
    );

    expect(ctx.audit.entries).toEqual([
      expect.objectContaining({
        userId: adminUser.id,
        action: 'REPORT_EXPORT',
        entity: 'self_reports',
        newValue: {
          format: 'SUMMARY',
          filters: {
            dateFrom: '2027-03-01T05:00:00.000Z',
            dateTo: null,
            documentNumber: '111',
            iesId: null,
            programId: null,
          },
          rows: 1,
        },
      }),
    ]);
    expect(JSON.stringify(ctx.audit.entries)).not.toMatch(/NEUTRAL|sq-1/);
    expect(ctx.audit.transactions).toEqual([ctx.publicTransactions.tx]);
  });

  it('records the IES of an operator, whatever it filtered', async () => {
    await ctx.exports.export(
      { format: 'SUMMARY', iesId: 'ies-b' },
      operatorOf('ies-a'),
    );

    expect(ctx.audit.entries[0]).toMatchObject({ iesId: 'ies-a' });
  });

  it('gives every export its own entity id', async () => {
    await ctx.exports.export(SUMMARY, supervisorUser);
    await ctx.exports.export(SUMMARY, supervisorUser);

    const [first, second] = ctx.audit.entries;
    expect(first?.entityId).not.toBe(second?.entityId);
  });
});
