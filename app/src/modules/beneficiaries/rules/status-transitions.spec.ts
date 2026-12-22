import { describe, expect, it } from 'vitest';
import {
  BeneficiaryStatus,
  BeneficiaryStatusCause,
} from '../../../common/enums/index.js';
import {
  isAllowedStatusTransition,
  isBenefitLossReversal,
  isCauseOf,
  type StatusState,
} from './status-transitions.js';

const {
  ACTIVE: A,
  SUSPENDED: S,
  WITHDRAWN: W,
  GRADUATED: G,
} = BeneficiaryStatus;
const {
  SUSPENSION,
  DEFERRAL,
  WITHDRAWAL,
  BENEFIT_LOSS,
  GRADUATION,
  CONDONATION,
} = BeneficiaryStatusCause;

const state = (
  status: BeneficiaryStatus,
  cause: BeneficiaryStatusCause | null = null,
): StatusState => ({ status, cause });

const ACTIVE = state(A);
const SUSPENDED = state(S, SUSPENSION);
const FROZEN = state(S, DEFERRAL);
const WITHDRAWN = state(W, WITHDRAWAL);
const LOST = state(W, BENEFIT_LOSS);
const GRADUATED = state(G, GRADUATION);
const FORGIVEN = state(G, CONDONATION);

/** Every valid state: each status with each of its causes. */
const ALL = [ACTIVE, SUSPENDED, FROZEN, WITHDRAWN, LOST, GRADUATED, FORGIVEN];

const ALLOWED: Array<[StatusState, StatusState]> = [
  [ACTIVE, SUSPENDED],
  [ACTIVE, FROZEN],
  [ACTIVE, WITHDRAWN],
  [ACTIVE, GRADUATED],
  [SUSPENDED, ACTIVE],
  [SUSPENDED, WITHDRAWN],
  [SUSPENDED, LOST],
  [FROZEN, ACTIVE],
  [FROZEN, WITHDRAWN],
  [LOST, SUSPENDED],
];

const label = ({ status, cause }: StatusState) =>
  cause ? `${status}(${cause})` : status;

const isListed = (from: StatusState, to: StatusState) =>
  ALLOWED.some(([a, b]) => a === from && b === to);

const FORBIDDEN = ALL.flatMap((from) =>
  ALL.filter((to) => !isListed(from, to)).map(
    (to): [StatusState, StatusState] => [from, to],
  ),
);

describe('isCauseOf', () => {
  it.each([
    [A, null],
    [S, SUSPENSION],
    [S, DEFERRAL],
    [W, WITHDRAWAL],
    [W, BENEFIT_LOSS],
    [G, GRADUATION],
    [G, CONDONATION],
  ])('accepts %s with cause %s', (status, cause) => {
    expect(isCauseOf(status, cause)).toBe(true);
  });

  it.each([
    [A, SUSPENSION],
    [S, null],
    [S, BENEFIT_LOSS],
    [W, null],
    [W, DEFERRAL],
    [G, null],
    [G, WITHDRAWAL],
  ])('rejects %s with cause %s', (status, cause) => {
    expect(isCauseOf(status, cause)).toBe(false);
  });
});

describe('isAllowedStatusTransition', () => {
  it('covers the 49 combinations of the seven states', () => {
    expect(ALLOWED.length + FORBIDDEN.length).toBe(49);
  });

  it.each(ALLOWED.map(([from, to]) => [label(from), label(to), from, to]))(
    'allows %s → %s',
    (_from, _to, from, to) => {
      expect(isAllowedStatusTransition(from, to)).toBe(true);
    },
  );

  it.each(FORBIDDEN.map(([from, to]) => [label(from), label(to), from, to]))(
    'rejects %s → %s',
    (_from, _to, from, to) => {
      expect(isAllowedStatusTransition(from, to)).toBe(false);
    },
  );

  it('rejects a target whose cause does not match its status', () => {
    expect(isAllowedStatusTransition(ACTIVE, state(S))).toBe(false);
    expect(isAllowedStatusTransition(ACTIVE, state(W, DEFERRAL))).toBe(false);
  });

  it.each([WITHDRAWN, GRADUATED, FORGIVEN])(
    'treats $status($cause) as final',
    (from) => {
      expect(ALL.some((to) => isAllowedStatusTransition(from, to))).toBe(false);
    },
  );

  it('only restores the suspension preceding the loss', () => {
    expect(ALL.filter((to) => isAllowedStatusTransition(LOST, to))).toEqual([
      SUSPENDED,
    ]);
  });

  it('never reaches CONDONATION by a status change', () => {
    expect(ALL.some((from) => isAllowedStatusTransition(from, FORGIVEN))).toBe(
      false,
    );
  });

  it('reactivates only a suspended or deferred beneficiary', () => {
    const reactivated = ALL.filter((from) =>
      isAllowedStatusTransition(from, ACTIVE),
    );

    expect(reactivated).toEqual([SUSPENDED, FROZEN]);
  });
});

describe('isBenefitLossReversal', () => {
  it('recognizes only WITHDRAWN(BENEFIT_LOSS) → SUSPENDED(SUSPENSION)', () => {
    const reversals = ALL.flatMap((from) =>
      ALL.filter((to) => isBenefitLossReversal(from, to)).map((to) => [
        from,
        to,
      ]),
    );

    expect(reversals).toEqual([[LOST, SUSPENDED]]);
  });
});
