// cspell:words nosniff Fetc Fpasswd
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
import { InMemoryEvidenceDao } from './support/evidence-fakes.js';
import { FakeTenantTransactionRunner } from './support/recording-ports.js';
import { TestApi, type ApiSession } from './support/test-api.js';

const PERIOD = 'period-2026-1';
const PDF = Buffer.from('%PDF-1.7\nevidence');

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
    FakeBeneficiaryDirectory.owners.set('b-a', {
      id: 'b-a',
      iesId: iesA,
      documentNumber: '1094001',
    });
    FakeBeneficiaryDirectory.owners.set('b-b', {
      id: 'b-b',
      iesId: iesB,
      documentNumber: '1094001',
    });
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

  it('rejects spreadsheets', async () => {
    await upload(operatorA, PDF, { name: 'grades.xlsx' }).expect(400);
  });
});
