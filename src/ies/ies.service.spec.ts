import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { vi } from 'vitest';
import {
  GRADING_MODEL_AVAILABILITY,
  type GradingModelAvailabilityPort,
  IES_AUDIT_LOGGER,
  IES_ESTADOS,
  IES_ROLES,
  IES_TRANSACTION_RUNNER,
  type IesAuditEntry,
  type IesAuditLoggerPort,
  IesModule,
  IesService,
  type RequestActor,
  type TransactionRunnerPort,
} from './index.js';

const adminActor: RequestActor = {
  id: 'admin-1',
  role: IES_ROLES.ADMIN,
  iesId: null,
};

describe('IesService', () => {
  let service: IesService;
  let auditEntries: Array<{ entry: IesAuditEntry; tx: unknown }>;
  let hasPublishedModelMock: ReturnType<
    typeof vi.fn<GradingModelAvailabilityPort['hasPublishedModel']>
  >;
  const txSentinel = { __tx: 'ies-tx-1' };

  beforeEach(async () => {
    auditEntries = [];
    hasPublishedModelMock = vi
      .fn<GradingModelAvailabilityPort['hasPublishedModel']>()
      .mockResolvedValue(false);

    const auditLoggerMock: IesAuditLoggerPort = {
      record: async (entry, tx) => {
        auditEntries.push({ entry, tx });
      },
    };

    const txRunnerMock: TransactionRunnerPort = {
      run: async (work) => work(txSentinel),
    };

    const moduleRef = await Test.createTestingModule({
      imports: [IesModule],
    })
      .overrideProvider(IES_AUDIT_LOGGER)
      .useValue(auditLoggerMock)
      .overrideProvider(IES_TRANSACTION_RUNNER)
      .useValue(txRunnerMock)
      .overrideProvider(GRADING_MODEL_AVAILABILITY)
      .useValue({ hasPublishedModel: hasPublishedModelMock })
      .compile();

    service = moduleRef.get(IesService);
  });

  it('should create an IES automatically in BORRADOR state and log in bitácora transactionally', async () => {
    const created = await service.create(
      {
        nombre: '  Universidad del Atlántico  ',
        nit: ' 890102257 - 3 ',
        datosContacto: {
          nombreContacto: '  Coordinación Becas ',
          correo: ' becas@uniatlantico.edu.co ',
        },
      },
      adminActor,
    );

    expect(created.id).toBeTruthy();
    expect(created.nombre).toBe('Universidad del Atlántico');
    expect(created.nit).toBe('890102257-3');
    expect(created.estado).toBe(IES_ESTADOS.BORRADOR);
    expect(created.datosContacto).toEqual({
      nombreContacto: 'Coordinación Becas',
      correo: 'becas@uniatlantico.edu.co',
    });

    expect(auditEntries).toHaveLength(1);
    expect(auditEntries[0]?.tx).toBe(txSentinel);
    expect(auditEntries[0]?.entry).toMatchObject({
      usuarioId: 'admin-1',
      accion: 'CREATE',
      entidad: 'ies',
      entidadId: created.id,
      valorAnterior: null,
    });
  });

  it('should throw 409 Conflict when creating an IES with a duplicate NIT', async () => {
    await service.create(
      { nombre: 'Universidad A', nit: '890101000-1' },
      adminActor,
    );

    await expect(
      service.create(
        { nombre: 'Universidad B', nit: ' 890101000-1 ' },
        adminActor,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('should restrict OPERADOR_IES to GET only their own IES and reject others with 403', async () => {
    const iesA = await service.create(
      { nombre: 'IES Alfa', nit: '900111222-1' },
      adminActor,
    );
    const iesB = await service.create(
      { nombre: 'IES Beta', nit: '900333444-2' },
      adminActor,
    );

    const operatorA: RequestActor = {
      id: 'op-1',
      role: IES_ROLES.OPERADOR_IES,
      iesId: iesA.id,
    };

    const listForOperator = await service.findAll({}, operatorA);
    expect(listForOperator.map((item) => item.id)).toEqual([iesA.id]);

    const ownDetail = await service.findOne(iesA.id, operatorA);
    expect(ownDetail.id).toBe(iesA.id);

    await expect(service.findOne(iesB.id, operatorA)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(
      service.create({ nombre: 'Otra', nit: '900555666-3' }, operatorA),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      service.update(iesA.id, { nombre: 'Hack' }, operatorA),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should reject OPERADOR_IES without an assigned iesId', async () => {
    const brokenOperator: RequestActor = {
      id: 'op-broken',
      role: IES_ROLES.OPERADOR_IES,
      iesId: null,
    };

    await expect(service.findAll({}, brokenOperator)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('should block manual transition to ACTIVA when the IES has no published grading model', async () => {
    const created = await service.create(
      { nombre: 'IES Sin Modelo', nit: '800123456-7' },
      adminActor,
    );
    hasPublishedModelMock.mockResolvedValueOnce(false);

    await expect(
      service.update(created.id, { estado: IES_ESTADOS.ACTIVA }, adminActor),
    ).rejects.toThrow(ConflictException);
  });

  it('should allow transition to ACTIVA when a published grading model exists and audit the change', async () => {
    const created = await service.create(
      { nombre: 'IES Con Modelo', nit: '800987654-1' },
      adminActor,
    );
    hasPublishedModelMock.mockResolvedValueOnce(true);

    const updated = await service.update(
      created.id,
      {
        estado: IES_ESTADOS.ACTIVA,
        motivo: 'Modelo inicial verificado',
      },
      adminActor,
    );

    expect(updated.estado).toBe(IES_ESTADOS.ACTIVA);
    expect(auditEntries).toHaveLength(2);
    expect(auditEntries[1]?.entry).toMatchObject({
      accion: 'STATE_CHANGE',
      entidad: 'ies',
      entidadId: created.id,
      motivo: 'Modelo inicial verificado',
      valorAnterior: expect.objectContaining({ estado: IES_ESTADOS.BORRADOR }),
      valorNuevo: expect.objectContaining({ estado: IES_ESTADOS.ACTIVA }),
    });
  });

  it('should prevent updating NIT to one already used by another IES', async () => {
    await service.create({ nombre: 'IES Uno', nit: '111111111-1' }, adminActor);
    const iesTwo = await service.create(
      { nombre: 'IES Dos', nit: '222222222-2' },
      adminActor,
    );

    await expect(
      service.update(iesTwo.id, { nit: '111111111-1' }, adminActor),
    ).rejects.toThrow(ConflictException);
  });

  it('should transition IES from BORRADOR to ACTIVA on grading-model.published idempotently', async () => {
    const created = await service.create(
      { nombre: 'IES Evento', nit: '333333333-3' },
      adminActor,
    );

    const activated = await service.handleGradingModelPublished({
      iesId: created.id,
      modeloId: 'model-1',
      version: 1,
      usuarioId: 'admin-1',
    });
    expect(activated.estado).toBe(IES_ESTADOS.ACTIVA);

    // Calling twice must be idempotent without extra audit entries
    const secondCall = await service.handleGradingModelPublished({
      iesId: created.id,
      modeloId: 'model-1',
      version: 1,
      usuarioId: 'admin-1',
    });
    expect(secondCall.estado).toBe(IES_ESTADOS.ACTIVA);
    expect(auditEntries).toHaveLength(2);
  });

  it('should filter list by estado and search query, and throw 404/400 on invalid inputs', async () => {
    const ies = await service.create(
      { nombre: 'Corporación Universitaria', nit: '444444444-4' },
      adminActor,
    );

    const bySearch = await service.findAll(
      { search: 'Corporación' },
      adminActor,
    );
    expect(bySearch).toHaveLength(1);
    expect(bySearch[0]?.id).toBe(ies.id);

    const byEstado = await service.findAll(
      { estado: IES_ESTADOS.ACTIVA },
      adminActor,
    );
    expect(byEstado).toHaveLength(0);

    await expect(
      service.findOne('non-existent-id', adminActor),
    ).rejects.toThrow(NotFoundException);
    await expect(service.update(ies.id, {}, adminActor)).rejects.toThrow(
      BadRequestException,
    );
    await expect(
      service.create({ nombre: '   ', nit: '555555555-5' }, adminActor),
    ).rejects.toThrow(BadRequestException);
  });
});
