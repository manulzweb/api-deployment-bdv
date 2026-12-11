import { IesStatus } from '../../common/enums/index.js';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FakeTransactionRunner,
  RecordingAuditLogWriter,
} from '../../../test/support/recording-ports.js';
import { adminUser, operatorOf } from '../../../test/support/users.js';
import { ScopeService } from '../auth/index.js';
import { AuditLogWriter } from '../../common/ports/audit-log-writer.js';
import { TransactionRunner } from '../../common/ports/transaction-runner.js';
import { GradingModelAvailability } from './grading-model-availability.js';
import { IesService } from './ies.service.js';
import { IesRepository } from './repositories/ies.repository.js';
import { InMemoryIesRepository } from '../../../test/support/in-memory/in-memory-ies.repository.js';

describe('IesService', () => {
  const gradingModels = { hasPublishedModel: vi.fn() };
  const scope = { assertIesAccess: vi.fn() };
  let transactions: FakeTransactionRunner;
  let audit: RecordingAuditLogWriter;
  let service: IesService;

  const createIes = (name: string, taxId: string) =>
    service.create({ name, taxId }, adminUser);

  beforeEach(async () => {
    gradingModels.hasPublishedModel.mockReset().mockResolvedValue(false);
    scope.assertIesAccess.mockReset().mockResolvedValue(undefined);
    transactions = new FakeTransactionRunner();
    audit = new RecordingAuditLogWriter();

    const moduleRef = await Test.createTestingModule({
      providers: [
        IesService,
        { provide: IesRepository, useClass: InMemoryIesRepository },
        { provide: TransactionRunner, useValue: transactions },
        { provide: AuditLogWriter, useValue: audit },
        { provide: GradingModelAvailability, useValue: gradingModels },
        { provide: ScopeService, useValue: scope },
      ],
    }).compile();
    service = moduleRef.get(IesService);
  });

  it('creates the IES as DRAFT and audits it in the same transaction', async () => {
    const created = await createIes('Universidad del Atlántico', '890102257-3');

    expect(created).toMatchObject({
      status: IesStatus.DRAFT,
      contactInfo: null,
    });
    expect(audit.entries).toMatchObject([
      { action: 'CREATE', userId: adminUser.id, entityId: created.id },
    ]);
    expect(audit.transactions).toEqual([transactions.tx]);
  });

  it('rejects a NIT that is already registered, ignoring case', async () => {
    await createIes('Uno', '111-A');
    const other = await createIes('Dos', '222-B');

    await expect(createIes('Tres', '111-a')).rejects.toThrow(ConflictException);
    await expect(
      service.update(other.id, { taxId: '111-A' }, adminUser),
    ).rejects.toThrow(ConflictException);
  });

  it('lets an IES keep its own NIT on update', async () => {
    const ies = await createIes('Uno', '111-A');

    await expect(
      service.update(ies.id, { taxId: '111-a' }, adminUser),
    ).resolves.toMatchObject({ taxId: '111-a' });
  });

  it('lists only the operator own IES', async () => {
    const own = await createIes('Alfa', '1');
    await createIes('Beta', '2');

    const listed = await service.findAll({}, operatorOf(own.id));

    expect(listed.map(({ id }) => id)).toEqual([own.id]);
    await expect(
      service.findAll({ search: 'beta' }, operatorOf(own.id)),
    ).resolves.toEqual([]);
  });

  it('checks the scope before returning a detail', async () => {
    const ies = await createIes('Alfa', '1');
    scope.assertIesAccess.mockRejectedValueOnce(new NotFoundException());

    await expect(service.findOne(ies.id, operatorOf('other'))).rejects.toThrow(
      NotFoundException,
    );
  });

  it('filters by status and by name or NIT', async () => {
    const ies = await createIes('University Corporation', '444-4');

    await expect(
      service.findAll({ search: 'corporation' }, adminUser),
    ).resolves.toEqual([ies]);
    await expect(
      service.findAll({ search: '444' }, adminUser),
    ).resolves.toEqual([ies]);
    await expect(
      service.findAll({ status: IesStatus.ACTIVE }, adminUser),
    ).resolves.toEqual([]);
  });

  it('keeps the omitted fields and clears the contact data sent as null', async () => {
    const ies = await service.create(
      { name: 'Uno', taxId: '1', contactInfo: { phone: '300' } },
      adminUser,
    );

    const renamed = await service.update(ies.id, { name: 'Dos' }, adminUser);
    expect(renamed.contactInfo).toEqual({ phone: '300' });

    const cleared = await service.update(
      ies.id,
      { contactInfo: null },
      adminUser,
    );
    expect(cleared).toMatchObject({ name: 'Dos', contactInfo: null });
  });

  it('only activates an IES that has a published grading model', async () => {
    const ies = await createIes('Uno', '1');
    const activate = () =>
      service.update(
        ies.id,
        { status: IesStatus.ACTIVE, reason: 'Model verified' },
        adminUser,
      );

    await expect(activate()).rejects.toThrow(ConflictException);

    gradingModels.hasPublishedModel.mockResolvedValue(true);
    await expect(activate()).resolves.toMatchObject({
      status: IesStatus.ACTIVE,
    });
    expect(audit.entries.at(-1)).toMatchObject({
      action: 'STATUS_CHANGE',
      reason: 'Model verified',
      oldValue: { status: IesStatus.DRAFT },
      newValue: { status: IesStatus.ACTIVE },
    });
  });

  it('activates the IES once when its grading model is published', async () => {
    const ies = await createIes('Uno', '1');
    const event = { iesId: ies.id, gradingModelId: 'model-1', version: 1 };

    await service.handleGradingModelPublished(event);
    const repeated = await service.handleGradingModelPublished(event);

    expect(repeated.status).toBe(IesStatus.ACTIVE);
    expect(audit.entries).toHaveLength(2);
  });

  it('answers 404 when the IES does not exist', async () => {
    await expect(service.findOne('missing', adminUser)).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.exists('missing')).resolves.toBe(false);
  });
});
