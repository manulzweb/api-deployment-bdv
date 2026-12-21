import { text } from 'node:stream/consumers';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { InMemoryEvidenceDao } from '../../../test/support/evidence-fakes.js';
import {
  FakeTenantTransactionRunner,
  MemoryFileStorage,
  RecordingAuditLogger,
} from '../../../test/support/recording-ports.js';
import { adminUser } from '../../../test/support/users.js';
import { EvidenceFileFormat } from '../../common/enums/index.js';
import type { BeneficiaryDirectory } from './beneficiary-directory.js';
import { EvidencesService } from './evidences.service.js';
import type { IesFolderDirectory } from './ies-folder-directory.js';
import type { PeriodDirectory } from './period-directory.js';

const PDF = Buffer.from('%PDF-1.7 evidence');
const pdfFile = {
  originalName: 'grades.pdf',
  mimeType: 'application/pdf',
  content: PDF,
};
const form = { periodId: 'period-1', evidenceType: 'Grade certificate' };

/** Beneficiary "b-1" of IES "ies-1"; any other id answers 404. */
const beneficiaries: BeneficiaryDirectory = {
  findAccessible: async (id) => {
    if (id !== 'b-1') throw new NotFoundException();
    return { id, iesId: 'ies-1', documentNumber: '1.094.001' };
  },
};
const periods: PeriodDirectory = {
  assertExists: async (id) => {
    if (id !== 'period-1') throw new NotFoundException();
  },
};
const iesFolders: IesFolderDirectory = { folderOf: async () => 'SIM-900001' };

describe('EvidencesService', () => {
  let dao: InMemoryEvidenceDao;
  let storage: MemoryFileStorage;
  let audit: RecordingAuditLogger;
  let transactions: FakeTenantTransactionRunner;
  let service: EvidencesService;

  const upload = (file = pdfFile, beneficiaryId = 'b-1', dto = form) =>
    service.upload({ beneficiaryId, dto, file }, adminUser);

  beforeEach(() => {
    dao = new InMemoryEvidenceDao();
    storage = new MemoryFileStorage();
    audit = new RecordingAuditLogger();
    transactions = new FakeTenantTransactionRunner();
    service = new EvidencesService(
      dao,
      transactions,
      audit,
      storage,
      beneficiaries,
      periods,
      iesFolders,
    );
  });

  it('stores the file under a random name in the IES folder', async () => {
    const evidence = await upload();

    expect(evidence).toMatchObject({
      beneficiaryId: 'b-1',
      iesId: 'ies-1',
      fileFormat: EvidenceFileFormat.PDF,
      sizeBytes: PDF.length,
      filePath: `SIM-900001/1-094-001/${evidence.id}.pdf`,
      uploadedById: adminUser.id,
    });
    expect(evidence.fileHash).toMatch(/^[0-9a-f]{64}$/);
    expect([...storage.files.keys()]).toEqual([evidence.filePath]);
    expect(transactions.iesIds).toEqual(['ies-1']);
  });

  it('audits the upload in the same transaction, without the path', async () => {
    const evidence = await upload();

    expect(audit.entries).toMatchObject([
      {
        action: 'EVIDENCE_UPLOAD',
        entity: 'evidence',
        entityId: evidence.id,
        studentId: 'b-1',
        iesId: 'ies-1',
      },
    ]);
    expect(audit.entries[0].newValue).not.toHaveProperty('filePath');
    expect(audit.transactions).toEqual([transactions.tx]);
  });

  it('rejects a file that is not allowed before storing anything', async () => {
    await expect(
      upload({ ...pdfFile, originalName: 'grades.exe' }),
    ).rejects.toThrow(BadRequestException);
    await expect(upload({ ...pdfFile, mimeType: 'image/png' })).rejects.toThrow(
      BadRequestException,
    );
    expect(storage.files.size).toBe(0);
  });

  it('answers 404 for a beneficiary or a period it cannot reach', async () => {
    await expect(upload(pdfFile, 'other')).rejects.toThrow(NotFoundException);
    await expect(
      upload(pdfFile, 'b-1', { ...form, periodId: 'missing' }),
    ).rejects.toThrow(NotFoundException);
    expect(storage.files.size).toBe(0);
  });

  it('deletes the file again when its record fails', async () => {
    dao.failWith = new Error('database down');

    await expect(upload()).rejects.toThrow('database down');
    expect(storage.files.size).toBe(0);
  });

  it('streams the file of an evidence as an attachment', async () => {
    const evidence = await upload();

    const download = await service.download('b-1', evidence.id, adminUser);

    expect(download).toMatchObject({
      fileName: `evidence-${evidence.id}.pdf`,
      mimeType: 'application/pdf',
    });
    await expect(text(download.content)).resolves.toBe(PDF.toString());
  });

  it('answers 404 for an evidence of another beneficiary', async () => {
    const evidence = await upload();
    dao.rows.set(evidence.id, { ...evidence, beneficiaryId: 'b-2' });

    await expect(
      service.download('b-1', evidence.id, adminUser),
    ).rejects.toThrow(NotFoundException);
  });

  it('answers 404 when the file is missing from the storage', async () => {
    const evidence = await upload();
    storage.files.clear();

    await expect(
      service.download('b-1', evidence.id, adminUser),
    ).rejects.toThrow(NotFoundException);
  });

  it('lists the evidences of a beneficiary, filtered by period', async () => {
    await upload();
    await upload();

    await expect(
      service.findAll('b-1', { page: 1, limit: 20 }, adminUser),
    ).resolves.toMatchObject({ meta: { total: 2 } });
    await expect(
      service.findAll(
        'b-1',
        { page: 1, limit: 20, periodId: 'period-2' },
        adminUser,
      ),
    ).resolves.toMatchObject({ meta: { total: 0 } });
  });
});
