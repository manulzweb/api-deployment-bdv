import { IesStatus } from '../../common/enums/index.js';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FakeTransactionRunner,
  MemoryFileStorage,
  RecordingAuditLogger,
} from '../../../test/fakes/recording-ports.js';
import { adminUser, operatorOf } from '../../../test/helpers/users.js';
import { ScopeService } from '../auth/index.js';
import { AuditLogger } from '../../common/ports/audit-logger.js';
import { IesFolders } from '../../common/ports/file-storage.js';
import { TransactionRunner } from '../../common/ports/transaction-runner.js';
import { GradingModelAvailability } from '../../common/ports/grading-model-availability.js';
import { IesService } from './ies.service.js';
import { IesDao } from './dao/ies.dao.js';
import { InMemoryIesDao } from '../../../test/fakes/in-memory-ies-periods.js';

const PAGE = { page: 1, limit: 20 };

describe('IesService', () => {
  const gradingModels = { hasPublishedModel: vi.fn() };
  const scope = { assertIesAccess: vi.fn() };
  let transactions: FakeTransactionRunner;
  let audit: RecordingAuditLogger;
  let storage: MemoryFileStorage;
  let service: IesService;

  const createIes = (name: string, taxId: string) =>
    service.create({ name, taxId }, adminUser);

  beforeEach(async () => {
    gradingModels.hasPublishedModel.mockReset().mockResolvedValue(false);
    scope.assertIesAccess.mockReset().mockResolvedValue(undefined);
    transactions = new FakeTransactionRunner();
    audit = new RecordingAuditLogger();
    storage = new MemoryFileStorage();

    const moduleRef = await Test.createTestingModule({
      providers: [
        IesService,
        { provide: IesDao, useClass: InMemoryIesDao },
        { provide: TransactionRunner, useValue: transactions },
        { provide: AuditLogger, useValue: audit },
        { provide: GradingModelAvailability, useValue: gradingModels },
        { provide: ScopeService, useValue: scope },
        { provide: IesFolders, useValue: storage },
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

  it('creates the storage folder of the IES, named after its NIT', async () => {
    await createIes('Uno', 'sim-900001');

    expect([...storage.folders]).toEqual(['SIM-900001']);
  });

  it('locks the NIT once the IES stores files', async () => {
    const ies = await createIes('Uno', '111-A');
    await storage.write({ folder: '111-A', name: 'a.pdf' }, Buffer.from('x'));

    await expect(
      service.update(ies.id, { taxId: '222-B' }, adminUser),
    ).rejects.toThrow(ConflictException);
    await expect(
      service.update(ies.id, { taxId: '111-a', name: 'Dos' }, adminUser),
    ).resolves.toMatchObject({ name: 'Dos' });
  });

  it('refuses a NIT whose folder already holds files of another IES', async () => {
    await storage.write({ folder: '333-C', name: 'a.pdf' }, Buffer.from('x'));

    await expect(createIes('Dos', '333-c')).rejects.toThrow(ConflictException);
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

    const listed = await service.findAll(PAGE, operatorOf(own.id));

    expect(listed.data.map(({ id }) => id)).toEqual([own.id]);
    expect(listed.meta.total).toBe(1);
    await expect(
      service.findAll({ ...PAGE, search: 'beta' }, operatorOf(own.id)),
    ).resolves.toMatchObject({ data: [], meta: { total: 0 } });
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
      service.findAll({ ...PAGE, search: 'corporation' }, adminUser),
    ).resolves.toMatchObject({ data: [ies] });
    await expect(
      service.findAll({ ...PAGE, search: '444' }, adminUser),
    ).resolves.toMatchObject({ data: [ies] });
    await expect(
      service.findAll({ ...PAGE, status: IesStatus.ACTIVE }, adminUser),
    ).resolves.toMatchObject({ data: [] });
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

  it('registers an IES without delegation unless the administrator enables it', async () => {
    const plain = await createIes('Uno', '1');
    const delegating = await service.create(
      { name: 'Dos', taxId: '2', delegatesGradingModel: true },
      adminUser,
    );

    expect(plain.delegatesGradingModel ?? false).toBe(false);
    expect(delegating.delegatesGradingModel).toBe(true);
  });

  it('grants and revokes the grading model delegation, auditing each change in the transaction', async () => {
    const ies = await createIes('Uno', '1');

    const granted = await service.update(
      ies.id,
      { delegatesGradingModel: true, reason: 'Approved by the Secretariat' },
      adminUser,
    );
    expect(granted).toMatchObject({ delegatesGradingModel: true, name: 'Uno' });
    expect(audit.entries.at(-1)).toMatchObject({
      action: 'UPDATE',
      reason: 'Approved by the Secretariat',
      newValue: { delegatesGradingModel: true },
    });
    expect(audit.transactions.at(-1)).toBe(transactions.tx);

    const revoked = await service.update(
      ies.id,
      { delegatesGradingModel: false },
      adminUser,
    );
    expect(revoked.delegatesGradingModel).toBe(false);
    expect(audit.entries.at(-1)).toMatchObject({
      oldValue: { delegatesGradingModel: true },
      newValue: { delegatesGradingModel: false },
    });
    expect(audit.transactions.at(-1)).toBe(transactions.tx);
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
