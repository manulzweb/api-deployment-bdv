import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { FollowUpStatus } from '../../common/enums/index.js';
import type { AuditLogger } from '../../common/ports/audit-logger.js';
import {
  FakeTenantTransactionRunner,
  RecordingAuditLogger,
} from '../../../test/support/recording-ports.js';
import { adminUser } from '../../../test/support/users.js';
import type { ScopeService } from '../auth/index.js';
import { AlertActionsService } from './alert-actions.service.js';
import type { AlertAction, AlertRef } from './alert-actions.types.js';
import type { AlertActionDao } from './dao/alert-action.dao.js';

const alert: AlertRef = {
  id: 'alert',
  iesId: 'ies',
  beneficiaryId: 'student',
  studentName: 'Student',
  alertType: 'CUTOFF_MISSING',
  status: FollowUpStatus.OPEN,
};
const stored: AlertAction = {
  id: 'action',
  alertId: 'alert',
  description: 'Call',
  assigneeId: null,
  dueDate: null,
  status: FollowUpStatus.OPEN,
  createdById: 'admin',
  completedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

function setup(found: AlertRef | null = alert) {
  const dao = {
    findAlert: vi.fn().mockResolvedValue(found),
    findById: vi.fn().mockResolvedValue(stored),
    canBeAssigned: vi.fn().mockResolvedValue(false),
    create: vi.fn(),
    update: vi.fn().mockImplementation((_id, changes) => ({
      ...stored,
      ...changes,
    })),
  };
  const audit = new RecordingAuditLogger();
  const service = new AlertActionsService(
    dao as unknown as AlertActionDao,
    { assertIesAccess: vi.fn() } as unknown as ScopeService,
    new FakeTenantTransactionRunner(),
    audit as AuditLogger,
  );
  return { dao, audit, service };
}

describe('AlertActionsService', () => {
  const create = (
    service: AlertActionsService,
    dto: { description: string; assigneeId?: string },
  ) => service.create('alert', dto, adminUser);

  it('answers 404 for an unknown alert', async () => {
    const { service } = setup(null);

    await expect(create(service, { description: 'x' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('adds no action to a closed alert', async () => {
    const { service, dao } = setup({
      ...alert,
      status: FollowUpStatus.CLOSED,
    });

    await expect(create(service, { description: 'x' })).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(dao.create).not.toHaveBeenCalled();
  });

  it('refuses an assignee outside the IES', async () => {
    const { service } = setup();

    await expect(
      create(service, { description: 'x', assigneeId: 'stranger' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('stamps the completion date and audits the status change', async () => {
    const { service, audit } = setup();

    const done = await service.update(
      { alertId: 'alert', actionId: 'action' },
      { status: FollowUpStatus.CLOSED },
      adminUser,
    );

    expect(done.completedAt).toBeInstanceOf(Date);
    expect(audit.entries[0]?.action).toBe('STATUS_CHANGE');
  });
});
