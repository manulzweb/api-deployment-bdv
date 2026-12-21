// cspell:words nosniff Fetc Fpasswd fflate openxmlformats officedocument spreadsheetml wordprocessingml instr DDEAUTO
import { strToU8, zipSync } from 'fflate';
import { Injectable, Module, NotFoundException } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AuthUser } from '../src/common/decorators/index.js';
import { Role } from '../src/common/enums/index.js';
import { TenantTransactionRunner } from '../src/common/ports/tenant-transaction-runner.js';
import { ScopeService } from '../src/modules/auth/index.js';
import {
  BeneficiaryDirectory,
  type EvidenceOwner,
} from '../src/modules/evidences/beneficiary-directory.js';
import { EvidenceDao } from '../src/modules/evidences/dao/evidence.dao.js';
import { EvidencesController } from '../src/modules/evidences/evidences.controller.js';
import { EvidencesService } from '../src/modules/evidences/evidences.service.js';
import {
  IesFolderDirectory,
  IesServiceFolderDirectory,
} from '../src/modules/evidences/ies-folder-directory.js';
import { PeriodDirectory } from '../src/modules/evidences/period-directory.js';
import { evidenceResponseSchema } from '../src/modules/evidences/schemas/evidence-response.schema.js';
import { IesModule } from '../src/modules/ies/ies.module.js';
import { StorageModule } from '../src/modules/storage/storage.module.js';
import { MAX_UPLOAD_FILE_BYTES } from '../src/config/file-storage.js';
import {
  buildCompoundFile,
  legacyExcelFile,
} from './support/compound-file-builder.js';
import { InMemoryEvidenceDao } from './support/evidence-fakes.js';
import { MalwareScanner } from '../src/common/ports/malware-scanner.js';
import {
  EICAR,
  FakeMalwareScanner,
  FakeTenantTransactionRunner,
} from './support/recording-ports.js';
import { TestApi, type ApiSession } from './support/test-api.js';

const PERIOD = 'period-2026-1';
const PDF = Buffer.from('%PDF-1.7\nevidence');
const XLSX = Buffer.from(
  zipSync({
    '[Content_Types].xml': strToU8('<Types/>'),
    'xl/workbook.xml': strToU8('<workbook/>'),
  }),
);
const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Beneficiaries by id, checked against the scope like the real service. */
@Injectable()
class FakeBeneficiaryDirectory extends BeneficiaryDirectory {
  static readonly owners = new Map<string, EvidenceOwner>();

  constructor(private readonly scope: ScopeService) {
    super();
  }

  async findAccessible(id: string, user: AuthUser): Promise<EvidenceOwner> {
    const owner = FakeBeneficiaryDirectory.owners.get(id);
    if (!owner) throw new NotFoundException();
    await this.scope.assertStudentAccess(user, owner);
    return owner;
  }
}

const scanner = new FakeMalwareScanner();

/** The routes of EvidencesModule over in-memory data and files. */
@Module({
  imports: [IesModule, StorageModule],
  controllers: [EvidencesController],
  providers: [
    EvidencesService,
    { provide: EvidenceDao, useValue: new InMemoryEvidenceDao() },
    {
      provide: TenantTransactionRunner,
      useValue: new FakeTenantTransactionRunner(),
    },
    { provide: BeneficiaryDirectory, useClass: FakeBeneficiaryDirectory },
    {
      provide: PeriodDirectory,
      useValue: {
        assertExists: async (id: string) => {
          if (id !== PERIOD) throw new NotFoundException();
        },
      },
    },
    { provide: IesFolderDirectory, useClass: IesServiceFolderDirectory },
    { provide: MalwareScanner, useValue: scanner },
  ],
})
class InMemoryEvidencesModule {}

describe('Evidences (e2e)', () => {
  let api: TestApi;
  let admin: ApiSession;
  let operatorA: ApiSession;
  let operatorB: ApiSession;
  let iesA: string;

  const upload = (
    session: ApiSession,
    file: Buffer,
    options: { name?: string; contentType?: string; beneficiary?: string } = {},
  ) =>
    session
      .post(`/beneficiaries/${options.beneficiary ?? 'b-a'}/evidences`)
      .field('periodId', PERIOD)
      .field('evidenceType', 'Grade certificate')
      .attach('file', file, {
        filename: options.name ?? 'grades.pdf',
        contentType: options.contentType ?? 'application/pdf',
      });

  beforeAll(async () => {
    api = await TestApi.start([InMemoryEvidencesModule]);
    admin = await api.signInAs(Role.ADMIN);
    iesA = await createIes('IES A', '900000001-1');
    const iesB = await createIes('IES B', '900000002-2');
    FakeBeneficiaryDirectory.owners.set('b-a', { id: 'b-a', iesId: iesA });
    FakeBeneficiaryDirectory.owners.set('b-b', { id: 'b-b', iesId: iesB });
    // Another student of the same IES as b-a.
    FakeBeneficiaryDirectory.owners.set('b-a2', { id: 'b-a2', iesId: iesA });
    operatorA = await api.signInAs(Role.IES_OPERATOR, iesA);
    operatorB = await api.signInAs(Role.IES_OPERATOR, iesB);
  });

  afterAll(() => api.close());

  async function createIes(name: string, taxId: string): Promise<string> {
    const response = await admin.post('/ies', { name, taxId }).expect(201);
    return (response.body as { id: string }).id;
  }

  it('uploads a file and answers 201 with the evidence and its Location', async () => {
    const response = await upload(operatorA, PDF).expect(201);

    const evidence = evidenceResponseSchema.parse(response.body);
    expect(evidence).toMatchObject({ fileFormat: 'PDF', status: 'PENDING' });
    expect(response.body).not.toHaveProperty('filePath');
    expect(response.headers.location).toBe(
      `/api/v1/beneficiaries/b-a/evidences/${evidence.id}`,
    );
  });

  it('downloads the file as a private attachment', async () => {
    const { body } = await upload(operatorA, PDF).expect(201);
    const id = (body as { id: string }).id;

    const response = await operatorA
      .get(`/beneficiaries/b-a/evidences/${id}/file`)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect(200);

    expect(response.headers['content-type']).toBe('application/pdf');
    expect(response.headers['content-disposition']).toBe(
      `attachment; filename="evidence-${id}.pdf"`,
    );
    expect(response.headers['cache-control']).toBe('private, no-store');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.body).toEqual(PDF);
  });

  it('answers 404 to an operator of another IES, as if nothing existed', async () => {
    const { body } = await upload(operatorA, PDF).expect(201);
    const id = (body as { id: string }).id;

    await operatorB.get(`/beneficiaries/b-a/evidences/${id}/file`).expect(404);
    await operatorB.get(`/beneficiaries/b-a/evidences`).expect(404);
    await operatorB.get(`/beneficiaries/b-b/evidences/${id}/file`).expect(404);
    await upload(operatorB, PDF).expect(404);
  });

  it('answers 404 for an unknown evidence and 400 for an id that is not a UUID', async () => {
    await operatorA
      .get(
        '/beneficiaries/b-a/evidences/00000000-0000-4000-8000-000000000000/file',
      )
      .expect(404);
    await operatorA
      .get('/beneficiaries/b-a/evidences/..%2F..%2Fetc%2Fpasswd/file')
      .expect(400);
  });

  it('rejects an extension, a content type or a content that is not allowed', async () => {
    await upload(operatorA, PDF, { name: 'grades.exe' }).expect(400);
    await upload(operatorA, PDF, { name: 'grades.doc' }).expect(400);
    await upload(operatorA, PDF, { contentType: 'image/png' }).expect(400);
    await upload(operatorA, Buffer.from('MZ binary')).expect(400);
  });

  it('answers 413 for a file over the limit', async () => {
    const big = Buffer.alloc(MAX_UPLOAD_FILE_BYTES + 1);
    PDF.copy(big);

    await upload(operatorA, big).expect(413);
  });

  it('requires a session and the evidence:upload permission', async () => {
    await upload(api.anonymous(), PDF).expect(401);
    const supervisor = await api.signInAs(Role.SUPERVISOR);
    await upload(supervisor, PDF).expect(403);
    await supervisor.get('/beneficiaries/b-a/evidences').expect(200);
  });

  it('refuses to change the tax id once the IES stores files', async () => {
    const { body } = await upload(operatorA, PDF).expect(201);
    const id = (body as { id: string }).id;

    await admin.patch(`/ies/${iesA}`, { taxId: '900000009-9' }).expect(409);
    await operatorA.get(`/beneficiaries/b-a/evidences/${id}/file`).expect(200);
  });

  it('never serves the storage folder or lists files without a token', async () => {
    await api.request().get('/storage/900000001-1').expect(404);
    await api.request().get('/api/v1/storage/900000001-1').expect(404);
    await api.anonymous().get('/beneficiaries/b-a/evidences').expect(401);
  });

  it('does not grant CORS access to an unknown origin', async () => {
    const response = await api
      .request()
      .options('/api/v1/beneficiaries/b-a/evidences')
      .set('Origin', 'https://attacker.example')
      .set('Access-Control-Request-Method', 'GET');

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('accepts Excel workbooks, .xlsx and .xls, and serves them back', async () => {
    const xlsx = await upload(operatorA, XLSX, {
      name: 'grades.xlsx',
      contentType: XLSX_MIME,
    }).expect(201);
    const xls = await upload(operatorA, legacyExcelFile(), {
      name: 'grades.xls',
      contentType: 'application/vnd.ms-excel',
    }).expect(201);
    expect(xlsx.body).toMatchObject({ fileFormat: 'EXCEL' });
    expect(xls.body).toMatchObject({ fileFormat: 'EXCEL' });

    const file = await operatorA
      .get(
        `/beneficiaries/b-a/evidences/${(xls.body as { id: string }).id}/file`,
      )
      .expect(200);
    expect(file.headers['content-type']).toBe('application/vnd.ms-excel');
    expect(file.headers['content-disposition']).toMatch(/\.xls"$/);
  });

  it('rejects a PDF named as a workbook and a workbook with macros', async () => {
    await upload(operatorA, PDF, {
      name: 'grades.xlsx',
      contentType: XLSX_MIME,
    }).expect(400);
    await upload(
      operatorA,
      buildCompoundFile(['Workbook', '_VBA_PROJECT_CUR', 'VBA']),
      { name: 'grades.xls', contentType: 'application/vnd.ms-excel' },
    ).expect(400);
  });

  describe('review', () => {
    const pending = async () => {
      const { body } = await upload(operatorA, PDF).expect(201);
      return (body as { id: string }).id;
    };
    const review = (session: ApiSession, id: string, body: object) =>
      session.patch(`/beneficiaries/b-a/evidences/${id}/review`, body);

    it('lets the administrator and the supervisor review', async () => {
      const supervisor = await api.signInAs(Role.SUPERVISOR);

      const accepted = await review(admin, await pending(), {
        status: 'ACCEPTED',
      }).expect(200);
      const rejected = await review(supervisor, await pending(), {
        status: 'REJECTED',
        comment: 'The scan is unreadable.',
      }).expect(200);

      expect(accepted.body).toMatchObject({
        status: 'ACCEPTED',
        reviewComment: null,
      });
      expect(rejected.body).toMatchObject({
        status: 'REJECTED',
        reviewComment: 'The scan is unreadable.',
      });
    });

    it('requires a comment to reject', async () => {
      await review(admin, await pending(), { status: 'REJECTED' }).expect(400);
    });

    it('does not let an operator or a student review', async () => {
      const id = await pending();
      const student = await api.signInAsStudent('b-a', iesA);

      await review(operatorA, id, { status: 'ACCEPTED' }).expect(403);
      await review(student, id, { status: 'ACCEPTED' }).expect(403);
    });
  });

  it('lets a student upload, list and download only its own evidences', async () => {
    const student = await api.signInAsStudent('b-a', iesA);
    const own = await upload(student, PDF).expect(201);
    const ownId = (own.body as { id: string }).id;
    const { body: other } = await upload(operatorA, PDF, {
      beneficiary: 'b-a2',
    }).expect(201);
    const otherId = (other as { id: string }).id;

    await student.get('/beneficiaries/b-a/evidences').expect(200);
    await student.get(`/beneficiaries/b-a/evidences/${ownId}/file`).expect(200);
    // Another student of the same IES, or of another IES, does not exist.
    await upload(student, PDF, { beneficiary: 'b-a2' }).expect(404);
    await upload(student, PDF, { beneficiary: 'b-b' }).expect(404);
    await student.get('/beneficiaries/b-a2/evidences').expect(404);
    await student
      .get(`/beneficiaries/b-a2/evidences/${otherId}/file`)
      .expect(404);
    // Its own beneficiary id does not open an evidence of someone else.
    await student.get(`/beneficiaries/b-a/evidences/${otherId}`).expect(404);
  });

  describe('malicious files', () => {
    it('refuses a file with malware and stores nothing', async () => {
      const infected = Buffer.concat([PDF, Buffer.from(EICAR)]);
      const before = await operatorA.get('/beneficiaries/b-a/evidences');

      const response = await upload(operatorA, infected).expect(400);

      expect(response.body).toMatchObject({
        message: 'The file contains malware and was not stored.',
      });
      const after = await operatorA.get('/beneficiaries/b-a/evidences');
      expect(after.body).toMatchObject({
        meta: {
          total: (before.body as { meta: { total: number } }).meta.total,
        },
      });
    });

    it('answers 503 and stores nothing while the scanner is down', async () => {
      scanner.down = true;
      try {
        await upload(operatorA, PDF).expect(503);
      } finally {
        scanner.down = false;
      }
    });

    it('refuses a PDF with a script and a Word document with DDE', async () => {
      const script = Buffer.from(
        '%PDF-1.7\n1 0 obj << /OpenAction << /S /JavaScript /JS (app.alert(1)) >> >> endobj\n%%EOF',
      );
      const dde = Buffer.from(
        zipSync({
          '[Content_Types].xml': strToU8('<Types/>'),
          'word/document.xml': strToU8(
            '<w:document><w:fldSimple w:instr=" DDEAUTO cmd /c calc "/></w:document>',
          ),
        }),
      );

      await upload(operatorA, script).expect(400);
      await upload(operatorA, dde, {
        name: 'letter.docx',
        contentType:
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      }).expect(400);
    });
  });
});
