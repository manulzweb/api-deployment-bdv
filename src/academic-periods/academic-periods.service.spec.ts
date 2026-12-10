import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { vi } from 'vitest';
import {
  ACADEMIC_PERIOD_OPENED_EVENT,
  AcademicPeriodsModule,
  AcademicPeriodsService,
  type IesExistenceCheckerPort,
  PERIODOS_AUDIT_LOGGER,
  PERIODOS_EVENT_EMITTER,
  PERIODOS_IES_EXISTENCE_CHECKER,
  PERIODOS_TRANSACTION_RUNNER,
  PERIODO_ESTADOS,
  PERIOD_ROLES,
  type PeriodAuditEntry,
  type PeriodAuditLoggerPort,
  type PeriodEventEmitterPort,
  type PeriodRequestActor,
  type PeriodTransactionRunnerPort,
} from './index.js';

const adminActor: PeriodRequestActor = {
  id: 'admin-1',
  role: PERIOD_ROLES.ADMIN,
  iesId: null,
};

const operatorActor: PeriodRequestActor = {
  id: 'op-1',
  role: PERIOD_ROLES.OPERADOR_IES,
  iesId: 'ies-1',
};

function buildValidPeriodPayload(codigo = '2027-01') {
  return {
    codigo,
    fechaInicio: '2027-01-15T00:00:00.000Z',
    fechaFin: '2027-06-30T23:59:59.000Z',
    fechaCierre: '2027-06-20T23:59:59.000Z',
    ventanasCargaCortes: [
      {
        nombre: 'Primer corte',
        corteOrden: 1,
        fechaInicio: '2027-02-15T00:00:00.000Z',
        fechaFin: '2027-03-10T23:59:59.000Z',
      },
    ],
    ventanasAutorreportes: [
      {
        nombre: 'Autorreporte marzo',
        fechaInicio: '2027-03-01T00:00:00.000Z',
        fechaFin: '2027-03-31T23:59:59.000Z',
      },
    ],
  };
}

describe('AcademicPeriodsService', () => {
  let service: AcademicPeriodsService;
  let auditEntries: Array<{ entry: PeriodAuditEntry; tx: unknown }>;
  let emittedEvents: Array<{ eventName: string; payload: unknown }>;
  let iesExistsMock: ReturnType<
    typeof vi.fn<IesExistenceCheckerPort['exists']>
  >;
  const txSentinel = { __tx: 'period-tx-1' };

  beforeEach(async () => {
    auditEntries = [];
    emittedEvents = [];
    iesExistsMock = vi
      .fn<IesExistenceCheckerPort['exists']>()
      .mockResolvedValue(true);

    const auditLoggerMock: PeriodAuditLoggerPort = {
      record: async (entry, tx) => {
        auditEntries.push({ entry, tx });
      },
    };

    const txRunnerMock: PeriodTransactionRunnerPort = {
      run: async (work) => work(txSentinel),
    };

    const eventEmitterMock: PeriodEventEmitterPort = {
      emit: (eventName, payload) => {
        emittedEvents.push({ eventName, payload });
      },
    };

    const moduleRef = await Test.createTestingModule({
      imports: [AcademicPeriodsModule],
    })
      .overrideProvider(PERIODOS_AUDIT_LOGGER)
      .useValue(auditLoggerMock)
      .overrideProvider(PERIODOS_TRANSACTION_RUNNER)
      .useValue(txRunnerMock)
      .overrideProvider(PERIODOS_EVENT_EMITTER)
      .useValue(eventEmitterMock)
      .overrideProvider(PERIODOS_IES_EXISTENCE_CHECKER)
      .useValue({ exists: iesExistsMock })
      .compile();

    service = moduleRef.get(AcademicPeriodsService);
  });

  it('should create a period in PROGRAMADO state, enforce unique codigo, and audit creation', async () => {
    const created = await service.create(buildValidPeriodPayload(), adminActor);

    expect(created.id).toBeTruthy();
    expect(created.codigo).toBe('2027-01');
    expect(created.estado).toBe(PERIODO_ESTADOS.PROGRAMADO);
    expect(auditEntries).toHaveLength(1);
    expect(auditEntries[0]?.tx).toBe(txSentinel);
    expect(auditEntries[0]?.entry.accion).toBe('CREATE');

    await expect(
      service.create(buildValidPeriodPayload(' 2027-01 '), adminActor),
    ).rejects.toThrow(ConflictException);
  });

  it('should validate chronological coherence for period and nested windows', async () => {
    await expect(
      service.create(
        {
          ...buildValidPeriodPayload('2027-02'),
          fechaInicio: '2027-07-01T00:00:00.000Z',
          fechaFin: '2027-06-01T00:00:00.000Z',
        },
        adminActor,
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.create(
        {
          ...buildValidPeriodPayload('2027-03'),
          ventanasCargaCortes: [
            {
              nombre: 'Fuera de rango',
              fechaInicio: '2026-12-01T00:00:00.000Z',
              fechaFin: '2027-02-01T00:00:00.000Z',
            },
          ],
        },
        adminActor,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('should open a PROGRAMADO period, emit academic-period.opened, and reject non-ADMIN actors', async () => {
    const created = await service.create(buildValidPeriodPayload(), adminActor);

    await expect(service.open(created.id, operatorActor)).rejects.toThrow(
      ForbiddenException,
    );

    const opened = await service.open(created.id, adminActor);
    expect(opened.estado).toBe(PERIODO_ESTADOS.ABIERTO);
    expect(emittedEvents).toHaveLength(1);
    expect(emittedEvents[0]?.eventName).toBe(ACADEMIC_PERIOD_OPENED_EVENT);
    expect(emittedEvents[0]?.payload).toMatchObject({
      periodoId: created.id,
      codigo: '2027-01',
    });

    await expect(service.open(created.id, adminActor)).rejects.toThrow(
      ConflictException,
    );
  });

  it('should block structural date edits on a CERRADO period until reopened by ADMIN with motivo', async () => {
    const created = await service.create(buildValidPeriodPayload(), adminActor);
    await service.open(created.id, adminActor);
    const closed = await service.closeGlobal(
      created.id,
      { motivo: 'Cierre de prueba' },
      adminActor,
    );
    expect(closed.estado).toBe(PERIODO_ESTADOS.CERRADO);

    await expect(
      service.update(
        created.id,
        { fechaCierre: '2027-06-25T23:59:59.000Z' },
        adminActor,
      ),
    ).rejects.toThrow(ConflictException);

    await expect(
      service.reopen(created.id, { motivo: '   ' }, adminActor),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.reopen(created.id, { motivo: 'Corrección' }, operatorActor),
    ).rejects.toThrow(ForbiddenException);

    const reopened = await service.reopen(
      created.id,
      { motivo: 'Corrección extraordinaria' },
      adminActor,
    );
    expect(reopened.estado).toBe(PERIODO_ESTADOS.ABIERTO);

    const updatedAfterReopen = await service.update(
      created.id,
      { fechaCierre: '2027-06-25T23:59:59.000Z' },
      adminActor,
    );
    expect(updatedAfterReopen.fechaCierre.toISOString()).toBe(
      '2027-06-25T23:59:59.000Z',
    );
  });

  it('should extend deadline per IES in periodos_ies_config with mandatory motivo and update canWriteGrades', async () => {
    const created = await service.create(buildValidPeriodPayload(), adminActor);

    // Not open yet -> cannot write grades
    expect(
      await service.canWriteGrades(
        created.id,
        'ies-1',
        new Date('2027-05-01T00:00:00.000Z'),
      ),
    ).toBe(false);

    await service.open(created.id, adminActor);

    // Within base fechaCierre (2027-06-20) -> true
    expect(
      await service.canWriteGrades(
        created.id,
        'ies-1',
        new Date('2027-06-19T00:00:00.000Z'),
      ),
    ).toBe(true);

    // Past base fechaCierre (2027-06-22) -> false for both ies-1 and ies-2
    expect(
      await service.canWriteGrades(
        created.id,
        'ies-1',
        new Date('2027-06-22T00:00:00.000Z'),
      ),
    ).toBe(false);

    // Extending with date <= fechaCierre or missing motivo must fail
    await expect(
      service.extendDeadline(
        created.id,
        'ies-1',
        {
          nuevaFechaLimite: '2027-06-15T23:59:59.000Z',
          motivo: 'Inválida por fecha',
        },
        adminActor,
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.extendDeadline(
        created.id,
        'ies-1',
        {
          nuevaFechaLimite: '2027-07-05T23:59:59.000Z',
          motivo: '',
        },
        adminActor,
      ),
    ).rejects.toThrow(BadRequestException);

    // Valid extension for ies-1 only
    const config = await service.extendDeadline(
      created.id,
      'ies-1',
      {
        nuevaFechaLimite: '2027-07-05T23:59:59.000Z',
        motivo: 'Contingencia de plataforma en IES 1',
      },
      adminActor,
    );
    expect(config.fechaLimiteExtendida?.toISOString()).toBe(
      '2027-07-05T23:59:59.000Z',
    );

    // ies-1 can now write grades on 2027-06-28, while ies-2 remains blocked
    expect(
      await service.canWriteGrades(
        created.id,
        'ies-1',
        new Date('2027-06-28T00:00:00.000Z'),
      ),
    ).toBe(true);
    expect(
      await service.canWriteGrades(
        created.id,
        'ies-2',
        new Date('2027-06-28T00:00:00.000Z'),
      ),
    ).toBe(false);
  });

  it('should support per-IES closure blocking only that IES in canWriteGrades', async () => {
    const created = await service.create(buildValidPeriodPayload(), adminActor);
    await service.open(created.id, adminActor);

    // Operator for ies-1 cannot close ies-2
    await expect(
      service.closeForIes(created.id, 'ies-2', {}, operatorActor),
    ).rejects.toThrow(ForbiddenException);

    const closedIes1 = await service.closeForIes(
      created.id,
      'ies-1',
      { motivo: 'Notas consolidadas' },
      operatorActor,
    );
    expect(closedIes1.cerrado).toBe(true);

    // ies-1 blocked, ies-2 still allowed
    expect(
      await service.canWriteGrades(
        created.id,
        'ies-1',
        new Date('2027-05-01T00:00:00.000Z'),
      ),
    ).toBe(false);
    expect(
      await service.canWriteGrades(
        created.id,
        'ies-2',
        new Date('2027-05-01T00:00:00.000Z'),
      ),
    ).toBe(true);

    // Cannot extend deadline for an already closed IES
    await expect(
      service.extendDeadline(
        created.id,
        'ies-1',
        {
          nuevaFechaLimite: '2027-07-10T00:00:00.000Z',
          motivo: 'Intento tardío',
        },
        adminActor,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('should throw NotFoundException when IES or Periodo does not exist', async () => {
    const created = await service.create(buildValidPeriodPayload(), adminActor);
    await service.open(created.id, adminActor);

    await expect(service.findOne('missing-id')).rejects.toThrow(
      NotFoundException,
    );

    iesExistsMock.mockResolvedValueOnce(false);
    await expect(
      service.extendDeadline(
        created.id,
        'missing-ies',
        {
          nuevaFechaLimite: '2027-07-05T00:00:00.000Z',
          motivo: 'Test',
        },
        adminActor,
      ),
    ).rejects.toThrow(NotFoundException);
  });
});
