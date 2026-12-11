import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FakeTransactionRunner,
  RecordingAuditLogger,
} from '../../test/support/recording-ports.js';
import { adminUser, operatorOf } from '../../test/support/users.js';
import { AlcanceService } from '../auth/index.js';
import { AuditLogger } from '../common/audit/audit-logger.js';
import { TransactionRunner } from '../common/persistence/transaction-runner.js';
import { GradingModelAvailability } from './grading-model-availability.js';
import { IesService } from './ies.service.js';
import { IesRepository } from './repositories/ies.repository.js';
import { InMemoryIesRepository } from './repositories/in-memory-ies.repository.js';

describe('IesService', () => {
  const gradingModels = { hasPublishedModel: vi.fn() };
  const scope = { asegurarIes: vi.fn() };
  let transactions: FakeTransactionRunner;
  let audit: RecordingAuditLogger;
  let service: IesService;

  const createIes = (nombre: string, nit: string) =>
    service.create({ nombre, nit }, adminUser);

  beforeEach(async () => {
    gradingModels.hasPublishedModel.mockReset().mockResolvedValue(false);
    scope.asegurarIes.mockReset().mockResolvedValue(undefined);
    transactions = new FakeTransactionRunner();
    audit = new RecordingAuditLogger();

    const moduleRef = await Test.createTestingModule({
      providers: [
        IesService,
        { provide: IesRepository, useClass: InMemoryIesRepository },
        { provide: TransactionRunner, useValue: transactions },
        { provide: AuditLogger, useValue: audit },
        { provide: GradingModelAvailability, useValue: gradingModels },
        { provide: AlcanceService, useValue: scope },
      ],
    }).compile();
    service = moduleRef.get(IesService);
  });

  it('creates the IES as BORRADOR and audits it in the same transaction', async () => {
    const created = await createIes('Universidad del Atlántico', '890102257-3');

    expect(created).toMatchObject({ estado: 'BORRADOR', datosContacto: null });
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
      service.update(other.id, { nit: '111-A' }, adminUser),
    ).rejects.toThrow(ConflictException);
  });

  it('lets an IES keep its own NIT on update', async () => {
    const ies = await createIes('Uno', '111-A');

    await expect(
      service.update(ies.id, { nit: '111-a' }, adminUser),
    ).resolves.toMatchObject({ nit: '111-a' });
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
    scope.asegurarIes.mockRejectedValueOnce(new NotFoundException());

    await expect(service.findOne(ies.id, operatorOf('other'))).rejects.toThrow(
      NotFoundException,
    );
  });

  it('filters by status and by name or NIT', async () => {
    const ies = await createIes('Corporación Universitaria', '444-4');

    await expect(
      service.findAll({ search: 'corporación' }, adminUser),
    ).resolves.toEqual([ies]);
    await expect(
      service.findAll({ search: '444' }, adminUser),
    ).resolves.toEqual([ies]);
    await expect(
      service.findAll({ estado: 'ACTIVA' }, adminUser),
    ).resolves.toEqual([]);
  });

  it('keeps the omitted fields and clears the contact data sent as null', async () => {
    const ies = await service.create(
      { nombre: 'Uno', nit: '1', datosContacto: { telefono: '300' } },
      adminUser,
    );

    const renamed = await service.update(ies.id, { nombre: 'Dos' }, adminUser);
    expect(renamed.datosContacto).toEqual({ telefono: '300' });

    const cleared = await service.update(
      ies.id,
      { datosContacto: null },
      adminUser,
    );
    expect(cleared).toMatchObject({ nombre: 'Dos', datosContacto: null });
  });

  it('only activates an IES that has a published grading model', async () => {
    const ies = await createIes('Uno', '1');
    const activate = () =>
      service.update(
        ies.id,
        { estado: 'ACTIVA', motivo: 'Modelo verificado' },
        adminUser,
      );

    await expect(activate()).rejects.toThrow(ConflictException);

    gradingModels.hasPublishedModel.mockResolvedValue(true);
    await expect(activate()).resolves.toMatchObject({ estado: 'ACTIVA' });
    expect(audit.entries.at(-1)).toMatchObject({
      action: 'STATUS_CHANGE',
      reason: 'Modelo verificado',
      oldValue: { estado: 'BORRADOR' },
      newValue: { estado: 'ACTIVA' },
    });
  });

  it('activates the IES once when its grading model is published', async () => {
    const ies = await createIes('Uno', '1');
    const event = { iesId: ies.id, modeloId: 'model-1', version: 1 };

    await service.handleGradingModelPublished(event);
    const repeated = await service.handleGradingModelPublished(event);

    expect(repeated.estado).toBe('ACTIVA');
    expect(audit.entries).toHaveLength(2);
  });

  it('answers 404 when the IES does not exist', async () => {
    await expect(service.findOne('missing', adminUser)).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.exists('missing')).resolves.toBe(false);
  });
});
