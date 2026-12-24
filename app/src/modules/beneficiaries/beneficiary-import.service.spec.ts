import { labels } from './import/spanish-template.js';
import { IesService } from '../ies/ies.service.js';
import { ProgramsService } from '../programs/programs.service.js';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { AuthorizationModule } from '@nestjs/authorization';
import { Test } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AccessPolicy } from '../../common/guards/access.policy.js';
import { AuditLogger } from '../../common/ports/audit-logger.js';
import { TenantTransactionRunner } from '../../common/ports/tenant-transaction-runner.js';
import { buildBeneficiary } from '../../../test/fixtures/beneficiaries.js';
import {
  FakeIesDirectory,
  FakeProgramDirectory,
  InMemoryBeneficiaryDao,
  reference,
} from '../../../test/support/beneficiary-fakes.js';
import {
  FakeTenantTransactionRunner,
  RecordingAuditLogger,
} from '../../../test/support/recording-ports.js';
import { adminUser, operatorOf } from '../../../test/support/users.js';
import {
  buildXlsx,
  type CellInput,
} from '../../../test/support/xlsx-builder.js';
import { ScopeService } from '../auth/index.js';
import { BeneficiariesService } from './beneficiaries.service.js';
import { BENEFICIARY_SERVICES } from './beneficiary-services.js';
import { BeneficiaryRegistrationService } from './services/beneficiary-registration.service.js';
import { BeneficiaryImportService } from './beneficiary-import.service.js';
import {
  BeneficiaryDao,
  DuplicateDocumentNumberError,
} from './dao/beneficiary.dao.js';
import { IesDirectory } from './ies-directory.js';
import { IMPORT_COLUMNS, type ImportColumn } from './import/import-template.js';
import { ProgramDirectory } from './program-directory.js';
import { AccountInvitation } from '../users/account-invitation.js';
import { StudentAccountDao } from './dao/student-account.dao.js';
import { InMemoryStudentAccountDao } from '../../../test/support/student-account-fakes.js';

/** Synthetic row in template order; no real person is described here. */
const row = (
  documentNumber: string,
  overrides: Partial<Record<ImportColumn, CellInput>> = {},
): CellInput[] => {
  const values: Record<ImportColumn, CellInput> = {
    fullName: 'Test Student',
    documentNumber,
    email: `${documentNumber}@example.com`,
    phone: '3001234567',
    originSchool: 'Test School',
    iesId: 'ies-a',
    programId: 'program-a',
    currentSemester: 1,
    admissionDate: '2026-08-01',
    cohortYear: 2026,
    ...overrides,
    sex: overrides.sex ?? 'NOT_REPORTED',
  };
  return IMPORT_COLUMNS.map((column) => values[column]);
};

const workbook = (...rows: CellInput[][]) => ({
  content: buildXlsx({ rows: [[...IMPORT_COLUMNS], ...rows] }),
  fileName: 'beneficiaries.xlsx',
});

describe('BeneficiaryImportService', () => {
  let dao: InMemoryBeneficiaryDao;
  let audit: RecordingAuditLogger;
  let studentAccounts: InMemoryStudentAccountDao;
  let invitation: { send: ReturnType<typeof vi.fn> };
  let importService: BeneficiaryImportService;

  const build = async (programs: ProgramDirectory) => {
    const moduleRef = await Test.createTestingModule({
      imports: [AuthorizationModule.forRoot()],
      providers: [
        {
          provide: IesService,
          useValue: {
            findAll: async () => ({
              data: [{ id: 'ies-a', taxId: '123-4' }],
              meta: { hasNext: false },
            }),
          },
        },
        {
          provide: ProgramsService,
          useValue: {
            findAll: async () => ({
              data: [
                { id: 'program-a', name: 'Medicina' },
                { id: 'first', name: 'Física' },
                { id: 'second', name: 'FISICA' },
              ],
              meta: { hasNext: false },
            }),
          },
        },
        ...BENEFICIARY_SERVICES,
        BeneficiaryImportService,
        AccessPolicy,
        ScopeService,
        { provide: BeneficiaryDao, useValue: dao },
        {
          provide: TenantTransactionRunner,
          useValue: new FakeTenantTransactionRunner(),
        },
        { provide: AuditLogger, useValue: audit },
        { provide: IesDirectory, useValue: new FakeIesDirectory() },
        { provide: ProgramDirectory, useValue: programs },
        { provide: StudentAccountDao, useValue: studentAccounts },
        { provide: AccountInvitation, useValue: invitation },
      ],
    }).compile();
    return moduleRef.get(BeneficiaryImportService);
  };

  it('rejects hidden institutions and ambiguous or missing programs before writing', async () => {
    const file = {
      fileName: 'registro.xlsx',
      content: buildXlsx({
        rows: [
          labels,
          row('1', { iesId: '999-9', programId: 'Medicina' }),
          row('2', { iesId: '123-4', programId: 'Física' }),
          row('3', { iesId: '123-4', programId: 'Missing' }),
        ],
      }),
    };
    const user = operatorOf('ies-a');
    const review = await importService.validateWorkbook(file, user);
    const saved = await importService.importWorkbook(file, user);
    expect(saved.rejected).toEqual(review.rejected);
    expect(saved.rejected.map(({ row, reason }) => [row, reason])).toEqual([
      [2, 'NOT_FOUND'],
      [3, 'INVALID_ROW'],
      [4, 'NOT_FOUND'],
    ]);
    expect(dao.rows.size).toBe(0);
  });
  it('resolves a Spanish workbook in both review and import', async () => {
    const file = {
      fileName: 'registro.xlsx',
      content: buildXlsx({
        rows: [labels, row('1', { iesId: '123-4', programId: 'Medicina' })],
      }),
    };
    expect(
      (await importService.validateWorkbook(file, adminUser)).rejected,
    ).toEqual([]);
    expect(
      (await importService.importWorkbook(file, adminUser)).imported,
    ).toHaveLength(1);
  });
  beforeEach(async () => {
    dao = new InMemoryBeneficiaryDao();
    audit = new RecordingAuditLogger();
    studentAccounts = new InMemoryStudentAccountDao();
    invitation = { send: vi.fn(async () => undefined) };
    importService = await build(new FakeProgramDirectory());
  });

  it('reviews existing and in-file conflicts without creating records or audit entries', async () => {
    dao.rows.set('stored', buildBeneficiary({ documentNumber: '3' }));

    const result = await importService.validateWorkbook(
      workbook(
        row('1', { email: 'shared@example.com' }),
        row('2', { email: 'SHARED@example.com' }),
        row('3'),
        row('4', { programId: 'program-missing' }),
      ),
      adminUser,
    );

    expect(result).toMatchObject({
      totalRows: 4,
      rejected: [
        { row: 3, reason: 'DUPLICATE_IN_FILE', errors: [{ field: 'email' }] },
        { row: 4, reason: 'ALREADY_REGISTERED' },
        { row: 5, reason: 'NOT_FOUND' },
      ],
    });
    expect([...dao.rows.keys()]).toEqual(['stored']);
    expect(audit.entries).toEqual([]);
  });

  it('reviews an IES without a tenant schema as the import would reject it', async () => {
    dao.iesWithoutSchema.add('ies-a');

    const review = await importService.validateWorkbook(
      workbook(row('1')),
      adminUser,
    );
    const imported = await importService.importWorkbook(
      workbook(row('1')),
      adminUser,
    );

    expect(review.rejected).toEqual([
      expect.objectContaining({ row: 2, reason: 'NOT_FOUND' }),
    ]);
    expect(imported.rejected).toEqual(review.rejected);
    expect(dao.rows.size).toBe(0);
    expect(audit.entries).toEqual([]);
  });

  it('registers every valid row through the single registration rules', async () => {
    const result = await importService.importWorkbook(
      workbook(row('1'), row('2')),
      adminUser,
    );

    expect(result).toMatchObject({ totalRows: 2, validRows: 2, rejected: [] });
    expect(result.imported.map(({ row: number }) => number)).toEqual([2, 3]);
    expect([...dao.rows.keys()]).toEqual(
      result.imported.map(({ beneficiary }) => beneficiary.id),
    );
    expect(audit.entries.map(({ action }) => action)).toEqual([
      'CREATE',
      'CREATE',
    ]);
  });

  it('rejects a later row that repeats an email of the workbook', async () => {
    const result = await importService.importWorkbook(
      workbook(
        row('9100000001', { email: 'shared@example.com' }),
        row('9100000002', { email: 'SHARED@example.com' }),
      ),
      adminUser,
    );

    expect(result.imported).toHaveLength(1);
    expect(result.rejected).toMatchObject([
      { row: 3, reason: 'DUPLICATE_IN_FILE', errors: [{ field: 'email' }] },
    ]);
  });

  it('merges template and business rejections in row order', async () => {
    dao.rows.set('stored', buildBeneficiary({ documentNumber: '3' }));

    const result = await importService.importWorkbook(
      workbook(
        row('1'),
        row('2', { email: 'not-an-email' }),
        row('3'),
        row('1'),
        row('5', { programId: 'program-missing' }),
      ),
      adminUser,
    );

    expect(result.totalRows).toBe(5);
    expect(result.validRows).toBe(3);
    expect(result.imported.map(({ row: number }) => number)).toEqual([2]);
    expect(
      result.rejected.map(({ row: number, reason, errors }) => [
        number,
        reason,
        errors[0]?.field,
      ]),
    ).toEqual([
      [3, 'INVALID_ROW', 'email'],
      [4, 'ALREADY_REGISTERED', 'documentNumber'],
      [5, 'DUPLICATE_IN_FILE', 'documentNumber'],
      [6, 'NOT_FOUND', null],
    ]);
  });

  it('applies the operator scope to every row', async () => {
    const result = await importService.importWorkbook(
      workbook(row('1'), row('2', { iesId: 'ies-b', programId: 'program-b' })),
      operatorOf('ies-a'),
    );

    expect(result.imported.map(({ row: number }) => number)).toEqual([2]);
    expect(result.rejected).toEqual([
      {
        row: 3,
        reason: 'NOT_FOUND',
        errors: [{ field: null, message: expect.any(String) }],
      },
    ]);
    expect([...dao.rows.values()].map(({ iesId }) => iesId)).toEqual(['ies-a']);
  });

  it('reports an inactive program as a rejected row', async () => {
    const programs = new FakeProgramDirectory();
    programs.programs.set(
      'program-a',
      reference('program-a', 'ies-a', { active: false }),
    );
    importService = await build(programs);

    const result = await importService.importWorkbook(
      workbook(row('1'), row('2')),
      adminUser,
    );

    expect(result.rejected).toEqual([
      {
        row: 2,
        reason: 'NOT_FOUND',
        errors: [{ field: null, message: 'Program "program-a" is inactive.' }],
      },
      {
        row: 3,
        reason: 'NOT_FOUND',
        errors: [{ field: null, message: 'Program "program-a" is inactive.' }],
      },
    ]);
    expect(dao.rows.size).toBe(0);
  });

  it('reports a semester beyond the program duration as an invalid row', async () => {
    const programs = new FakeProgramDirectory();
    programs.programs.set(
      'program-a',
      reference('program-a', 'ies-a', { durationSemesters: 4 }),
    );
    importService = await build(programs);

    const result = await importService.importWorkbook(
      workbook(row('1', { currentSemester: 5 })),
      adminUser,
    );

    expect(result.rejected).toEqual([
      {
        row: 2,
        reason: 'INVALID_ROW',
        errors: [
          {
            field: 'currentSemester',
            message: 'Semester 5 exceeds the program duration of 4 semesters.',
          },
        ],
      },
    ]);
  });

  it('reports a duplicate caught by the unique index as ALREADY_REGISTERED', async () => {
    dao.failNextCreateWith = new DuplicateDocumentNumberError();

    const result = await importService.importWorkbook(
      workbook(row('1')),
      adminUser,
    );

    expect(result.rejected).toEqual([
      {
        row: 2,
        reason: 'ALREADY_REGISTERED',
        errors: [{ field: 'documentNumber', message: expect.any(String) }],
      },
    ]);
  });

  it('does not report an unrelated conflict as a duplicate document', async () => {
    const unrelated = new ConflictException('Some other conflict.');
    const moduleRef = await Test.createTestingModule({
      providers: [
        { provide: IesService, useValue: {} },
        { provide: ProgramsService, useValue: {} },
        BeneficiaryImportService,
        { provide: BeneficiariesService, useValue: {} },
        {
          provide: BeneficiaryRegistrationService,
          useValue: { create: vi.fn().mockRejectedValue(unrelated) },
        },
      ],
    }).compile();

    await expect(
      moduleRef
        .get(BeneficiaryImportService)
        .importWorkbook(workbook(row('1')), adminUser),
    ).rejects.toBe(unrelated);
  });

  it('keeps earlier rows registered when the infrastructure fails later (current behavior)', async () => {
    const create = dao.create.bind(dao);
    vi.spyOn(dao, 'create')
      .mockImplementationOnce(create)
      .mockRejectedValueOnce(new Error('connection lost'));

    await expect(
      importService.importWorkbook(
        workbook(row('1'), row('2'), row('3')),
        adminUser,
      ),
    ).rejects.toThrow('connection lost');
    // Row 2 stays stored and audited, row 3 is never processed, and the
    // error response lists none of them: see the pending decision.
    expect([...dao.rows.values()].map((b) => b.documentNumber)).toEqual(['1']);
    expect(audit.entries.map(({ action }) => action)).toEqual(['CREATE']);
  });

  it('lets a retry of the same file reject the rows already registered', async () => {
    await importService.importWorkbook(workbook(row('1')), adminUser);

    const retry = await importService.importWorkbook(
      workbook(row('1'), row('2')),
      adminUser,
    );

    expect(retry.imported.map(({ row: number }) => number)).toEqual([3]);
    expect(retry.rejected).toEqual([
      expect.objectContaining({ row: 2, reason: 'ALREADY_REGISTERED' }),
    ]);
  });

  it('registers each person once when a failed or unanswered import is retried', async () => {
    const file = () => workbook(row('1'), row('2'), row('3'));
    const create = dao.create.bind(dao);
    vi.spyOn(dao, 'create')
      .mockImplementationOnce(create)
      .mockImplementationOnce(create)
      .mockRejectedValueOnce(new Error('connection lost'));
    await expect(
      importService.importWorkbook(file(), adminUser),
    ).rejects.toThrow('connection lost');

    const retry = await importService.importWorkbook(file(), adminUser);
    // The answer to the retry is lost after its commit: the client sends it again.
    const second = await importService.importWorkbook(file(), adminUser);

    expect(retry.imported.map(({ row: number }) => number)).toEqual([4]);
    expect(
      retry.rejected.map(({ row: number, reason }) => [number, reason]),
    ).toEqual([
      [2, 'ALREADY_REGISTERED'],
      [3, 'ALREADY_REGISTERED'],
    ]);
    expect(second.imported).toEqual([]);
    expect(second.rejected).toHaveLength(3);
    expect([...dao.rows.values()].map((b) => b.documentNumber)).toEqual([
      '1',
      '2',
      '3',
    ]);
    expect(dao.registrationHistory).toHaveLength(3);
    expect(studentAccounts.rows.size).toBe(3);
    expect(audit.entries.map(({ action }) => action)).toEqual([
      'CREATE',
      'CREATE',
      'CREATE',
    ]);
    const invited = invitation.send.mock.calls.map(([account]) => account.id);
    expect(new Set(invited).size).toBe(3);
    expect(invited).toHaveLength(3);
  });

  it('does not turn an unexpected failure into a rejected row', async () => {
    dao.failNextCreateWith = new Error('connection lost');

    await expect(
      importService.importWorkbook(workbook(row('1')), adminUser),
    ).rejects.toThrow('connection lost');
  });

  it('answers 400 for a file that is not an .xlsx workbook', async () => {
    await expect(
      importService.importWorkbook(
        { ...workbook(row('1')), fileName: 'beneficiaries.csv' },
        adminUser,
      ),
    ).rejects.toThrow('Only .xlsx workbooks are accepted.');
  });

  it('answers 400 with a safe message for a broken workbook', async () => {
    const attempt = importService.importWorkbook(
      { content: new Uint8Array([1, 2, 3]), fileName: 'x.XLSX' },
      adminUser,
    );

    await expect(attempt).rejects.toThrow(BadRequestException);
    await expect(attempt).rejects.toThrow(
      'The file is not a valid XLSX workbook.',
    );
  });
});
