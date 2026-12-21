import { describe, expect, it } from 'vitest';
import { BeneficiaryStatus } from '../../../common/enums/index.js';
import { isAllowedStatusTransition } from './status-transitions.js';

const {
  ACTIVE,
  DEFERRED,
  SUSPENDED,
  BENEFIT_LOST,
  WITHDRAWN,
  GRADUATED,
  CONDONED,
} = BeneficiaryStatus;

const ALL = Object.values(BeneficiaryStatus);

const ALLOWED: Array<[BeneficiaryStatus, BeneficiaryStatus]> = [
  [ACTIVE, DEFERRED],
  [ACTIVE, SUSPENDED],
  [ACTIVE, GRADUATED],
  [ACTIVE, WITHDRAWN],
  [DEFERRED, ACTIVE],
  [SUSPENDED, ACTIVE],
  [SUSPENDED, BENEFIT_LOST],
  [BENEFIT_LOST, SUSPENDED],
  [GRADUATED, CONDONED],
];

const isListed = (from: BeneficiaryStatus, to: BeneficiaryStatus) =>
  ALLOWED.some(([a, b]) => a === from && b === to);

const FORBIDDEN = ALL.flatMap((from) =>
  ALL.filter((to) => !isListed(from, to)).map(
    (to): [BeneficiaryStatus, BeneficiaryStatus] => [from, to],
  ),
);

describe('isAllowedStatusTransition', () => {
  it.each(ALLOWED)('allows %s → %s', (from, to) => {
    expect(isAllowedStatusTransition(from, to)).toBe(true);
  });

  it.each(FORBIDDEN)('rejects %s → %s', (from, to) => {
    expect(isAllowedStatusTransition(from, to)).toBe(false);
  });

  it.each(ALL)('rejects keeping %s as a change (provisional)', (status) => {
    expect(isAllowedStatusTransition(status, status)).toBe(false);
  });

  it.each([WITHDRAWN, CONDONED])('treats %s as final', (status) => {
    expect(ALL.some((to) => isAllowedStatusTransition(status, to))).toBe(false);
  });

  it('only restores the state preceding the loss', () => {
    expect(
      ALL.filter((to) => isAllowedStatusTransition(BENEFIT_LOST, to)),
    ).toEqual([SUSPENDED]);
  });

  it('reactivates only a deferred or suspended beneficiary', () => {
    const reactivated = ALL.filter((from) =>
      isAllowedStatusTransition(from, ACTIVE),
    );

    expect(reactivated).toEqual([DEFERRED, SUSPENDED]);
  });
});
