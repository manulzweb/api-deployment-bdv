import { ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  studentUser,
  supervisorUser,
} from '../../../../test/fixtures/self-reports.js';
import { adminUser, operatorOf } from '../../../../test/support/users.js';
import type { SelfReport } from '../self-reports.types.js';
import {
  canExportAnswers,
  canSeeAnswers,
  canSeeScores,
} from './answer-visibility.js';

const report: SelfReport = {
  id: 'r1',
  iesId: 'ies-a',
  beneficiaryId: 'b1',
  periodId: 'p1',
  windowName: 'March',
  formId: 'form-v1',
  trend: 'ON_ALERT',
  submittedAt: new Date('2027-03-10T15:00:00.000Z'),
};

describe('canSeeAnswers', () => {
  it('lets the administrator see the answers (functional description)', () => {
    expect(canSeeAnswers(report, adminUser)).toBe(true);
  });

  it('lets the student who answered see them (provisional)', () => {
    expect(canSeeAnswers(report, studentUser('b1', 'ies-a'))).toBe(true);
  });

  // Not extended to other roles until their access is approved.
  it.each([
    ['an operator of the same IES', operatorOf('ies-a')],
    ['a supervisor', supervisorUser],
    ['the same beneficiary id in another IES', studentUser('b1', 'ies-b')],
    ['another student', studentUser('b2', 'ies-a')],
  ])('withholds them from %s', (_case, user) => {
    expect(canSeeAnswers(report, user)).toBe(false);
  });

  it('answers 409 for a student account without an IES', () => {
    expect(() => canSeeAnswers(report, studentUser('b1', null))).toThrow(
      ConflictException,
    );
  });
});

describe('canSeeScores', () => {
  it('lets only the administrator see the scoring of a form', () => {
    expect(canSeeScores(adminUser)).toBe(true);
    for (const user of [
      operatorOf('ies-a'),
      supervisorUser,
      studentUser('b1', 'ies-a'),
    ]) {
      expect(canSeeScores(user)).toBe(false);
    }
  });
});

describe('canExportAnswers', () => {
  it('lets only the administrator download the answers', () => {
    expect(canExportAnswers(adminUser)).toBe(true);
    for (const user of [
      operatorOf('ies-a'),
      supervisorUser,
      studentUser('b1', 'ies-a'),
    ]) {
      expect(canExportAnswers(user)).toBe(false);
    }
  });
});
