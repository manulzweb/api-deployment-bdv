import { ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  studentUser,
  supervisorUser,
  syntheticAnswers,
} from '../../../../test/fixtures/self-reports.js';
import { adminUser, operatorOf } from '../../../../test/support/users.js';
import type { SelfReport } from '../self-reports.types.js';
import { withVisibleAnswers } from './answer-visibility.js';

const report: SelfReport = {
  id: 'r1',
  iesId: 'ies-a',
  beneficiaryId: 'b1',
  periodId: 'p1',
  windowName: 'March',
  formId: 'form-v1',
  answers: syntheticAnswers(),
  trend: 'ON_ALERT',
  submittedAt: new Date('2027-03-10T15:00:00.000Z'),
};

// PROVISIONAL fail-closed policy until access to the answers is approved.
describe('withVisibleAnswers', () => {
  it('gives the student who answered its answers', () => {
    expect(withVisibleAnswers(report, studentUser('b1', 'ies-a'))).toEqual(
      report,
    );
  });

  it.each([
    ['an operator of the same IES', operatorOf('ies-a')],
    ['an administrator', adminUser],
    ['a supervisor', supervisorUser],
    ['the same beneficiary id in another IES', studentUser('b1', 'ies-b')],
    ['another student', studentUser('b2', 'ies-a')],
  ])('withholds the answers from %s but keeps the trend', (_case, user) => {
    expect(withVisibleAnswers(report, user)).toEqual({
      ...report,
      answers: null,
    });
  });

  it('answers 409 for a student account without an IES', () => {
    expect(() => withVisibleAnswers(report, studentUser('b1', null))).toThrow(
      ConflictException,
    );
  });
});
