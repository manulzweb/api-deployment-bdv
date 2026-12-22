import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FakeTransactionRunner,
  RecordingAuditLogger,
  RecordingEventPublisher,
} from '../../../../test/support/recording-ports.js';
import { adminUser, operatorOf } from '../../../../test/support/users.js';
import {
  InMemoryClosedPeriodDao,
  InMemoryGradingModelAssignmentDao,
  InMemoryGradingModelDao,
} from '../../../../test/support/in-memory-grading-models.js';
import { ClosedPeriodDao } from '../dao/closed-period.dao.js';
import {
  GradingModelVersionStatus,
  IesStatus,
  PeriodStatus,
} from '../../../common/enums/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import { EventPublisher } from '../../../common/ports/event-publisher.js';
import { TransactionRunner } from '../../../common/ports/transaction-runner.js';
import { AcademicPeriodsService } from '../../academic-periods/services/academic-periods.service.js';
import { ScopeService } from '../../auth/index.js';
import { IesService } from '../../ies/ies.service.js';
import { ProgramsService } from '../../programs/programs.service.js';
import { GradingModelAssignmentDao } from '../dao/grading-model-assignment.dao.js';
import { GradingModelDao } from '../dao/grading-model.dao.js';
import type { CreateGradingModelDto } from '../dto/create-grading-model.dto.js';
import { AssignedGradingModelAvailability } from '../grading-model-availability.adapter.js';
import { GRADING_MODEL_ASSIGNED_EVENT } from '../grading-models.types.js';
import { GRADING_MODEL_TEMPLATES } from '../rules/grading-model-templates.js';
import { GradingModelAssignmentsService } from './grading-model-assignments.service.js';
import { GradingModelPublicationService } from './grading-model-publication.service.js';
import { GradingModelsService } from './grading-models.service.js';

const m1 = (): CreateGradingModelDto => {
  const template = GRADING_MODEL_TEMPLATES.find(({ key }) => key === 'M1');
  if (!template) throw new Error('M1 template is missing.');
  return structuredClone(template.body);
};

const period = (id: string, startDate: string, status = PeriodStatus.OPEN) => ({
  id,
  code: id,
  status,
  startDate: new Date(startDate),
});

describe('Grading model services', () => {
  const periodsById = new Map([
    ['2026-2', period('2026-2', '2026-07-15')],
    ['2027-1', period('2027-1', '2027-01-25', PeriodStatus.SCHEDULED)],
    ['2026-1', period('2026-1', '2026-01-20', PeriodStatus.CLOSED)],
  ]);
  const ies = {
    findOne: vi.fn(),
    handleGradingModelPublished: vi.fn(),
  };
  let closedPeriods: InMemoryClosedPeriodDao;
  const periods = {
    findOne: vi.fn(async (id: string) => {
      const found = periodsById.get(id);
      if (!found) throw new NotFoundException();
      return found;
    }),
  };
  const scope = { assertCanConfigureGradingModel: vi.fn() };
  const programs = {
    findReference: vi.fn(async (id: string) =>
      id === 'medicine' ? { id, iesId: 'ies-1' } : null,
    ),
  };
  let audit: RecordingAuditLogger;
  let events: RecordingEventPublisher;
  let gradingModels: GradingModelsService;
  let publication: GradingModelPublicationService;
  let assignments: GradingModelAssignmentsService;
  let availability: AssignedGradingModelAvailability;

  const createPublished = async (code = 'M1_PUBLISHED') => {
    const { version } = await gradingModels.create(
      { ...m1(), code },
      adminUser,
    );
    return (await publication.publish(version.id, adminUser)).version;
  };

  beforeEach(async () => {
    closedPeriods = new InMemoryClosedPeriodDao();
    for (const { id, code, startDate, status } of periodsById.values()) {
      if (status === PeriodStatus.CLOSED) {
        closedPeriods.close({ id, code, startDate, iesId: null });
      }
    }
    ies.findOne.mockReset().mockImplementation(async (id: string) => ({
      id,
      status: IesStatus.DRAFT,
    }));
    ies.handleGradingModelPublished.mockReset().mockResolvedValue(undefined);
    scope.assertCanConfigureGradingModel
      .mockReset()
      .mockResolvedValue(undefined);
    audit = new RecordingAuditLogger();
    events = new RecordingEventPublisher();

    const moduleRef = await Test.createTestingModule({
      providers: [
        GradingModelsService,
        GradingModelPublicationService,
        GradingModelAssignmentsService,
        AssignedGradingModelAvailability,
        { provide: GradingModelDao, useClass: InMemoryGradingModelDao },
        {
          provide: GradingModelAssignmentDao,
          useClass: InMemoryGradingModelAssignmentDao,
        },
        { provide: IesService, useValue: ies },
        { provide: AcademicPeriodsService, useValue: periods },
        { provide: ClosedPeriodDao, useValue: closedPeriods },
        { provide: ProgramsService, useValue: programs },
        { provide: ScopeService, useValue: scope },
        { provide: TransactionRunner, useClass: FakeTransactionRunner },
        { provide: AuditLogger, useValue: audit },
        { provide: EventPublisher, useValue: events },
      ],
    }).compile();

    gradingModels = moduleRef.get(GradingModelsService);
    publication = moduleRef.get(GradingModelPublicationService);
    assignments = moduleRef.get(GradingModelAssignmentsService);
    availability = moduleRef.get(AssignedGradingModelAvailability);
  });

  describe('creation and drafts', () => {
    it('creates the model with version 1 as a DRAFT and audits it', async () => {
      const { model, version } = await gradingModels.create(
        { ...m1(), code: 'cutoffs_m1' },
        adminUser,
      );

      expect(model).toMatchObject({ code: 'CUTOFFS_M1', modelType: 'CUTOFFS' });
      expect(version).toMatchObject({
        gradingModelId: model.id,
        version: 1,
        status: GradingModelVersionStatus.DRAFT,
        publishedAt: null,
      });
      expect(
        version.components.map(({ name, weightPct, position }) => ({
          name,
          weightPct,
          position,
        })),
      ).toEqual([
        { name: 'First cutoff', weightPct: 30, position: 1 },
        { name: 'Second cutoff', weightPct: 30, position: 2 },
        { name: 'Final cutoff', weightPct: 40, position: 3 },
      ]);
      expect(version.components.every(({ id }) => id.length > 0)).toBe(true);
      expect(audit.entries).toHaveLength(1);
      expect(audit.entries[0]).toMatchObject({ action: 'CREATE' });
    });

    it('rejects a duplicate code ignoring case', async () => {
      await gradingModels.create({ ...m1(), code: 'DUP' }, adminUser);
      await expect(
        gradingModels.create({ ...m1(), code: 'dup' }, adminUser),
      ).rejects.toThrow(ConflictException);
    });

    it('lets only an administrator edit the catalog', async () => {
      await expect(
        gradingModels.create(m1(), operatorOf('ies-1')),
      ).rejects.toThrow(ForbiddenException);
    });

    it('answers 400 with every incoherence of the content', async () => {
      const body = { ...m1(), scaleMin: 0, scaleMax: 5, passingGrade: 7 };
      await expect(gradingModels.create(body, adminUser)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('replaces the content of a DRAFT', async () => {
      const { version } = await gradingModels.create(m1(), adminUser);
      const changed = {
        ...m1(),
        components: [
          { name: 'Midterm', weightPct: 50, required: true },
          { name: 'Final', weightPct: 50, required: true },
        ],
      };

      const updated = await gradingModels.updateDraft(
        version.id,
        changed,
        adminUser,
      );
      expect(updated.version.components.map(({ name }) => name)).toEqual([
        'Midterm',
        'Final',
      ]);
      expect(audit.entries.at(-1)).toMatchObject({ action: 'UPDATE' });
    });

    it('answers 404 for an unknown model or version', async () => {
      await expect(gradingModels.findModel('missing')).rejects.toThrow(
        NotFoundException,
      );
      await expect(gradingModels.findVersion('missing')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('lists models with their versions', async () => {
      await gradingModels.create({ ...m1(), code: 'B_MODEL' }, adminUser);
      await gradingModels.create({ ...m1(), code: 'A_MODEL' }, adminUser);

      const { data: list } = await gradingModels.findAll({
        search: 'model',
        page: 1,
        limit: 20,
      });
      expect(list.map(({ model }) => model.code)).toEqual([
        'A_MODEL',
        'B_MODEL',
      ]);
      expect(list[0].versions).toHaveLength(1);
    });
  });

  describe('publication', () => {
    it('freezes the version with who published it and when', async () => {
      const version = await createPublished();

      expect(version).toMatchObject({
        status: GradingModelVersionStatus.PUBLISHED,
        publishedById: adminUser.id,
      });
      expect(version.publishedAt).toBeInstanceOf(Date);
      expect(audit.entries.at(-1)).toMatchObject({ action: 'STATUS_CHANGE' });
    });

    it('does not edit or publish a PUBLISHED version again', async () => {
      const version = await createPublished();

      await expect(
        gradingModels.updateDraft(version.id, m1(), adminUser),
      ).rejects.toThrow(ConflictException);
      await expect(publication.publish(version.id, adminUser)).rejects.toThrow(
        ConflictException,
      );
    });

    it('blocks weights that do not add up to 100', async () => {
      const body = m1();
      body.components[2].weightPct = 30;
      const { version } = await gradingModels.create(body, adminUser);

      await expect(publication.publish(version.id, adminUser)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('assignments', () => {
    it('puts a version in force, activates the IES and announces it', async () => {
      const version = await createPublished();
      expect(await availability.hasPublishedModel('ies-1')).toBe(false);

      const assignment = await assignments.assign(
        'ies-1',
        {
          versionId: version.id,
          fromPeriodId: '2026-2',
          programId: null,
          reason: null,
        },
        adminUser,
      );

      expect(assignment).toMatchObject({
        iesId: 'ies-1',
        programId: null,
        versionId: version.id,
        fromPeriodId: '2026-2',
        toPeriodId: null,
        registeredById: adminUser.id,
      });
      expect(await availability.hasPublishedModel('ies-1')).toBe(true);
      expect(ies.handleGradingModelPublished).toHaveBeenCalledWith(
        expect.objectContaining({ iesId: 'ies-1', version: 1 }),
      );
      expect(events.events[0]?.name).toBe(GRADING_MODEL_ASSIGNED_EVENT);
    });

    it('closes the previous assignment where the new one starts', async () => {
      const first = await createPublished('FIRST');
      const second = await createPublished('SECOND');
      const dto = { programId: null, reason: null };

      const old = await assignments.assign(
        'ies-1',
        { ...dto, versionId: first.id, fromPeriodId: '2026-2' },
        adminUser,
      );
      await assignments.assign(
        'ies-1',
        { ...dto, versionId: second.id, fromPeriodId: '2027-1' },
        adminUser,
      );

      const { data: list } = await assignments.findByIes(
        'ies-1',
        { page: 1, limit: 20 },
        adminUser,
      );
      expect(list.find(({ id }) => id === old.id)?.toPeriodId).toBe('2027-1');
      expect(list.filter(({ toPeriodId }) => toPeriodId === null)).toHaveLength(
        1,
      );
    });

    it('keeps program assignments apart from the IES one', async () => {
      const version = await createPublished();
      const dto = {
        versionId: version.id,
        fromPeriodId: '2026-2',
        reason: null,
      };

      await assignments.assign('ies-1', { ...dto, programId: null }, adminUser);
      await assignments.assign(
        'ies-1',
        { ...dto, programId: 'medicine' },
        adminUser,
      );

      const { data: list } = await assignments.findByIes(
        'ies-1',
        { page: 1, limit: 20 },
        adminUser,
      );
      expect(list.every(({ toPeriodId }) => toPeriodId === null)).toBe(true);
    });

    it('only targets a program of the same IES', async () => {
      const version = await createPublished();
      const dto = {
        versionId: version.id,
        fromPeriodId: '2026-2',
        reason: null,
      };

      await expect(
        assignments.assign(
          'ies-2',
          { ...dto, programId: 'medicine' },
          adminUser,
        ),
      ).rejects.toThrow(NotFoundException);
      await expect(
        assignments.assign(
          'ies-1',
          { ...dto, programId: 'unknown' },
          adminUser,
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('rejects drafts, closed periods and periods that do not move forward', async () => {
      const { version: draft } = await gradingModels.create(
        { ...m1(), code: 'DRAFT' },
        adminUser,
      );
      const published = await createPublished();
      const dto = { programId: null, reason: null };

      await expect(
        assignments.assign(
          'ies-1',
          { ...dto, versionId: draft.id, fromPeriodId: '2026-2' },
          adminUser,
        ),
      ).rejects.toThrow(ConflictException);
      await expect(
        assignments.assign(
          'ies-1',
          { ...dto, versionId: published.id, fromPeriodId: '2026-1' },
          adminUser,
        ),
      ).rejects.toThrow(ConflictException);

      await assignments.assign(
        'ies-1',
        { ...dto, versionId: published.id, fromPeriodId: '2027-1' },
        adminUser,
      );
      await expect(
        assignments.assign(
          'ies-1',
          { ...dto, versionId: published.id, fromPeriodId: '2026-2' },
          adminUser,
        ),
      ).rejects.toThrow(ConflictException);
      await expect(
        assignments.assign(
          'ies-1',
          { ...dto, versionId: published.id, fromPeriodId: '2027-1' },
          adminUser,
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('does not start in a period that the IES closed on its own', async () => {
      const version = await createPublished();
      closedPeriods.close({
        id: '2026-2',
        code: '2026-2',
        startDate: new Date('2026-07-15'),
        iesId: 'ies-1',
      });
      const dto = { versionId: version.id, programId: null, reason: null };

      await expect(
        assignments.assign(
          'ies-1',
          { ...dto, fromPeriodId: '2026-2' },
          adminUser,
        ),
      ).rejects.toThrow(ConflictException);
      await expect(
        assignments.assign(
          'ies-2',
          { ...dto, fromPeriodId: '2026-2' },
          adminUser,
        ),
      ).resolves.toMatchObject({ iesId: 'ies-2' });
    });

    it('does not cover a later period that is already closed', async () => {
      const version = await createPublished();
      const dto = { versionId: version.id, programId: null, reason: null };

      closedPeriods.close({
        id: '2027-1',
        code: '2027-1',
        startDate: new Date('2027-01-25'),
        iesId: 'ies-1',
      });
      await expect(
        assignments.assign(
          'ies-1',
          { ...dto, fromPeriodId: '2026-2' },
          adminUser,
        ),
      ).rejects.toThrow(/2027-1/);

      await expect(
        assignments.assign(
          'ies-2',
          { ...dto, fromPeriodId: '2026-2' },
          adminUser,
        ),
      ).resolves.toMatchObject({ iesId: 'ies-2' });
    });

    it('tells the policy whether the IES delegates its grading model', async () => {
      const version = await createPublished();
      ies.findOne.mockResolvedValue({
        id: 'ies-1',
        status: IesStatus.DRAFT,
        delegatesGradingModel: true,
      });

      await assignments.assign(
        'ies-1',
        {
          versionId: version.id,
          fromPeriodId: '2026-2',
          programId: null,
          reason: null,
        },
        operatorOf('ies-1'),
      );

      expect(scope.assertCanConfigureGradingModel).toHaveBeenCalledWith(
        operatorOf('ies-1'),
        { id: 'ies-1', delegatesGradingModel: true },
      );
      await expect(availability.hasPublishedModel('ies-1')).resolves.toBe(true);
    });

    it('answers 404 to an operator assigning to another IES, before the policy', async () => {
      const version = await createPublished();
      ies.findOne.mockRejectedValue(new NotFoundException());

      await expect(
        assignments.assign(
          'ies-2',
          {
            versionId: version.id,
            fromPeriodId: '2026-2',
            programId: null,
            reason: null,
          },
          operatorOf('ies-1'),
        ),
      ).rejects.toThrow(NotFoundException);
      expect(scope.assertCanConfigureGradingModel).not.toHaveBeenCalled();
      await expect(availability.hasPublishedModel('ies-2')).resolves.toBe(
        false,
      );
    });

    it('checks that the user may configure the model of that IES', async () => {
      const version = await createPublished();
      scope.assertCanConfigureGradingModel.mockRejectedValue(
        new ForbiddenException(),
      );

      await expect(
        assignments.assign(
          'ies-1',
          {
            versionId: version.id,
            fromPeriodId: '2026-2',
            programId: null,
            reason: null,
          },
          operatorOf('ies-1'),
        ),
      ).rejects.toThrow(ForbiddenException);
      expect(scope.assertCanConfigureGradingModel).toHaveBeenCalledWith(
        operatorOf('ies-1'),
        { id: 'ies-1', delegatesGradingModel: false },
      );
    });
  });
});
