import { NotImplementedException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { PendingSelfReportBeneficiaryLookup } from '../beneficiary-lookup.js';
import { PendingSelfReportTrendCalculator } from '../trend-calculator.js';
import { PendingSelfReportFormDao } from './pending-self-report-form.dao.js';
import { PendingSelfReportDao } from './pending-self-report.dao.js';

describe('pending adapters', () => {
  const dao = new PendingSelfReportDao();

  it.each([
    ['findByWindow', () => dao.findByWindow()],
    ['create', () => dao.create()],
    ['findById', () => dao.findById()],
    ['findAll', () => dao.findAll()],
  ])(
    'the DAO answers 501 on %s instead of pretending to persist',
    async (_name, call) => {
      await expect(call()).rejects.toThrow(NotImplementedException);
    },
  );

  it('the form DAO answers 501', async () => {
    await expect(new PendingSelfReportFormDao().findActive()).rejects.toThrow(
      NotImplementedException,
    );
  });

  it('the beneficiary lookup answers 501', async () => {
    await expect(
      new PendingSelfReportBeneficiaryLookup().find(),
    ).rejects.toThrow(NotImplementedException);
  });

  it('the trend calculator answers 501 instead of inventing a trend', () => {
    expect(() => new PendingSelfReportTrendCalculator().calculate()).toThrow(
      NotImplementedException,
    );
  });
});
