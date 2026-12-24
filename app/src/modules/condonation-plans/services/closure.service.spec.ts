import { describe, it, expect, vi } from 'vitest';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import { CondonationPlanStatus, Role } from '../../../common/enums/index.js';
import type { CondonationPlanDetail } from '../condonation-plans.types.js';
import {
  StalePlanStatusError,
  type IesTransaction,
} from '../dao/condonation-plan.dao.js';
import {
  annulPlanSchema,
  closePlanSchema,
  reopenPlanSchema,
} from '../schemas/closure.schema.js';
import { assertClosureReady, ClosureService } from './closure.service.js';
import { PlanAccessService } from './plan-access.service.js';
import { PlanWorkflowService } from './plan-workflow.service.js';

describe('Closure requirements', () => {
  const plan = {
    status: CondonationPlanStatus.COMPLETED,
    activities: [],
    intensityHours: 20,
    completedHours: 20,
    evidenceCounts: { PENDING: 0, ACCEPTED: 1, REJECTED: 1 },
  } as unknown as CondonationPlanDetail;
  it('requires explicit confirmation and a reason', () => {
    expect(closePlanSchema.safeParse({ reason: 'Verified' }).success).toBe(
      false,
    );
    expect(
      closePlanSchema.safeParse({ requirementsVerified: true, reason: ' ' })
        .success,
    ).toBe(false);
  });
  it('allows an accepted replacement and exact completion', () => {
    expect(() => assertClosureReady(plan)).not.toThrow();
  });
  it.each([
    { status: CondonationPlanStatus.PARTIAL },
    { completedHours: 19.99 },
    { evidenceCounts: { PENDING: 0, ACCEPTED: 0, REJECTED: 1 } },
    { evidenceCounts: { PENDING: 1, ACCEPTED: 1, REJECTED: 0 } },
  ])('rejects incomplete requirements %o', (change) => {
    expect(() => assertClosureReady({ ...plan, ...change })).toThrow();
  });
});

describe('Closure, reopening and annulment of plans', () => {
  const at = { iesId: 'ies-1', tx: {} } as unknown as IesTransaction;
  const completed = {
    id: 'plan-1',
    beneficiaryId: 'ben-1',
    periodId: 'per-1',
    status: CondonationPlanStatus.COMPLETED,
    activities: [],
    intensityHours: 20,
    completedHours: 20,
    evidenceCounts: { PENDING: 0, ACCEPTED: 2, REJECTED: 0 },
  } as unknown as CondonationPlanDetail;
  const record = {
    planId: 'plan-1',
    status: 'GRADUATED',
    cause: 'CONDONATION',
  };
  const closeDto = { reason: 'Verified', requirementsVerified: true } as const;
  const user = (role: Role) => ({ id: `${role}-1`, role }) as AuthUser;

  function setup(
    options: {
      plan?: Partial<CondonationPlanDetail> | null;
      others?: Array<{ status: CondonationPlanStatus }>;
      issued?: unknown;
      reopened?: unknown;
      iesId?: string | null;
      status?: 'ok' | 'stale';
    } = {},
  ) {
    const plan =
      options.plan === null ? null : { ...completed, ...options.plan };
    const plans = {
      findIesIdOfPlan: vi
        .fn()
        .mockResolvedValue(
          options.iesId === undefined ? 'ies-1' : options.iesId,
        ),
      findById: vi.fn().mockResolvedValue(plan),
      lockBeneficiary: vi.fn().mockResolvedValue(undefined),
      findByBeneficiary: vi.fn().mockResolvedValue(options.others ?? []),
      changeStatus: vi
        .fn()
        .mockImplementation((_id, change) =>
          options.status === 'stale'
            ? Promise.reject(new StalePlanStatusError())
            : Promise.resolve({ ...plan, status: change.to }),
        ),
    };
    const records = {
      find: vi.fn(),
      issue: vi.fn().mockResolvedValue(options.issued ?? record),
      reopen: vi.fn().mockResolvedValue(options.reopened ?? null),
    };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const transactions = {
      run: vi.fn((_ies: string, work: (tx: unknown) => unknown) => work(at.tx)),
    };
    const scope = { assertStudentAccess: vi.fn().mockResolvedValue(undefined) };
    const access = new PlanAccessService(
      plans as never,
      transactions as never,
      scope as never,
    );
    return {
      plans,
      records,
      audit,
      scope,
      closure: new ClosureService(
        access,
        plans as never,
        records as never,
        audit as never,
      ),
      workflow: new PlanWorkflowService(
        plans as never,
        {} as never,
        access,
        audit as never,
      ),
    };
  }

  it('closes with the hours and evidences summary and audits it', async () => {
    const { closure, records, audit } = setup();
    await closure.close('plan-1', closeDto, user(Role.ADMIN));
    expect(records.issue).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'plan-1' }),
      'Verified',
      'ADMIN-1',
      { completedHours: 20, committedHours: 20, acceptedEvidences: 2 },
      at,
    );
    expect(audit.record).toHaveBeenCalledTimes(1);
  });

  it('lets annulled plans through but blocks the rest', async () => {
    const annulled = setup({
      others: [
        { status: CondonationPlanStatus.COMPLETED },
        { status: CondonationPlanStatus.ANNULLED },
      ],
    });
    await expect(
      annulled.closure.close('plan-1', closeDto, user(Role.ADMIN)),
    ).resolves.toBeDefined();
    const blocked = setup({
      others: [{ status: CondonationPlanStatus.PARTIAL }],
    });
    await expect(
      blocked.closure.close('plan-1', closeDto, user(Role.ADMIN)),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(blocked.records.issue).not.toHaveBeenCalled();
  });

  it('answers 409 to a second closing and writes no audit', async () => {
    const { closure, records, audit } = setup();
    records.issue.mockResolvedValue(null);
    await expect(
      closure.close('plan-1', closeDto, user(Role.ADMIN)),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('refuses to close a plan that is not completed', async () => {
    const { closure } = setup({
      plan: { status: CondonationPlanStatus.PARTIAL },
    });
    await expect(
      closure.close('plan-1', closeDto, user(Role.ADMIN)),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('refuses a plan of another IES with 404 before any write', async () => {
    const { closure, workflow, scope, records } = setup();
    scope.assertStudentAccess.mockRejectedValue(new NotFoundException());
    await expect(
      closure.reopen('plan-1', { reason: 'Mistake' }, user(Role.ADMIN)),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      workflow.annul('plan-1', { reason: 'Mistake' }, user(Role.ADMIN)),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(records.reopen).not.toHaveBeenCalled();
    const unknown = setup({ iesId: null });
    await expect(
      unknown.closure.reopen('x', { reason: 'Mistake' }, user(Role.ADMIN)),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it.each([Role.IES_OPERATOR, Role.STUDENT])(
    'forbids %s from reopening or annulling',
    async (role) => {
      const { closure, workflow, records } = setup();
      await expect(
        closure.reopen('plan-1', { reason: 'Mistake' }, user(role)),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        workflow.annul('plan-1', { reason: 'Mistake' }, user(role)),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(records.reopen).not.toHaveBeenCalled();
    },
  );

  it.each([' ', ''])('requires a reason to reopen or annul (%j)', (reason) => {
    expect(reopenPlanSchema.safeParse({ reason }).success).toBe(false);
    expect(annulPlanSchema.safeParse({ reason }).success).toBe(false);
    expect(reopenPlanSchema.safeParse({}).success).toBe(false);
    expect(
      reopenPlanSchema.safeParse({ reason: 'Mistake', extra: 1 }).success,
    ).toBe(false);
  });

  it.each([Role.ADMIN, Role.SUPERVISOR])(
    '%s reopens and audits',
    async (role) => {
      const reopened = { planId: 'plan-1', cause: 'GRADUATION' };
      const { closure, records, audit } = setup({ reopened });
      await expect(
        closure.reopen('plan-1', { reason: 'Mistake' }, user(role)),
      ).resolves.toBe(reopened);
      expect(records.reopen).toHaveBeenCalledTimes(1);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'STATUS_CHANGE',
          reason: 'Mistake',
          oldValue: { status: 'GRADUATED', cause: 'CONDONATION' },
        }),
        at.tx,
      );
    },
  );

  it('answers 409 when there is nothing to reopen (double reopening)', async () => {
    const { closure, audit } = setup({ reopened: null });
    await expect(
      closure.reopen('plan-1', { reason: 'Mistake' }, user(Role.ADMIN)),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(audit.record).not.toHaveBeenCalled();
  });

  it.each([
    CondonationPlanStatus.DRAFT,
    CondonationPlanStatus.IN_REVIEW,
    CondonationPlanStatus.IN_PROGRESS,
    CondonationPlanStatus.PARTIAL,
    CondonationPlanStatus.NOT_COMPLETED,
  ])('annuls a %s plan, clears its semaphore and audits it', async (status) => {
    const { workflow, plans, audit } = setup({ plan: { status } });
    await workflow.annul('plan-1', { reason: 'Moved' }, user(Role.SUPERVISOR));
    expect(plans.changeStatus).toHaveBeenCalledWith(
      'plan-1',
      expect.objectContaining({
        from: status,
        to: CondonationPlanStatus.ANNULLED,
        trafficLight: null,
        reviewNotes: 'Moved',
      }),
      at,
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'Moved' }),
      at.tx,
    );
  });

  it.each([CondonationPlanStatus.COMPLETED, CondonationPlanStatus.ANNULLED])(
    'refuses to annul a %s plan',
    async (status) => {
      const { workflow, plans } = setup({ plan: { status } });
      await expect(
        workflow.annul('plan-1', { reason: 'Moved' }, user(Role.ADMIN)),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(plans.changeStatus).not.toHaveBeenCalled();
    },
  );

  it('turns a concurrent status change into 409 when annulling', async () => {
    const { workflow } = setup({ status: 'stale' });
    await expect(
      workflow.annul('plan-1', { reason: 'Moved' }, user(Role.ADMIN)),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
