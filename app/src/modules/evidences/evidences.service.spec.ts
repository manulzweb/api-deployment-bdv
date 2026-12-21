// cspell:words msword
import { text } from 'node:stream/consumers';
import {
  BadRequestException,
  InternalServerErrorException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { legacyWordFile } from '../../../test/support/compound-file-builder.js';
import { InMemoryEvidenceDao } from '../../../test/support/evidence-fakes.js';
import {
  EICAR,
  FakeMalwareScanner,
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
import type { UploadedEvidenceFile } from './rules/evidence-file.js';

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
    return { id, iesId: 'ies-1' };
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
  let scanner: FakeMalwareScanner;
  let service: EvidencesService;

  const upload = (
    file: UploadedEvidenceFile = pdfFile,
    beneficiaryId = 'b-1',
    dto = form,
  ) => service.upload({ beneficiaryId, dto, file }, adminUser);

  beforeEach(() => {
    dao = new InMemoryEvidenceDao();
    storage = new MemoryFileStorage();
    audit = new RecordingAuditLogger();
    transactions = new FakeTenantTransactionRunner();
    scanner = new FakeMalwareScanner();
    service = new EvidencesService(
      dao,
      transactions,
      audit,
      storage,
      beneficiaries,
      periods,
      iesFolders,
      scanner,
    );
  });

  describe('malware scan', () => {
    it('scans the file before storing it', async () => {
      await upload();

      expect(scanner.scanned).toEqual([PDF]);
    });

    it('refuses an infected file and stores nothing', async () => {
      const infected = Buffer.concat([PDF, Buffer.from(EICAR)]);

      await expect(upload({ ...pdfFile, content: infected })).rejects.toThrow(
        BadRequestException,
      );
      expect(storage.files.size).toBe(0);
      expect(dao.rows.size).toBe(0);
    });

    it('refuses every file while the scanner is down (fails closed)', async () => {
      scanner.down = true;

      await expect(upload()).rejects.toThrow(ServiceUnavailableException);
      expect(storage.files.size).toBe(0);
    });

    it('does not scan a file of the wrong type or out of scope', async () => {
      await expect(
        upload({ ...pdfFile, originalName: 'run.exe' }),
      ).rejects.toThrow(BadRequestException);
      await expect(upload(pdfFile, 'other')).rejects.toThrow(NotFoundException);
      expect(scanner.scanned).toEqual([]);
    });
  });

  describe('download', () => {
    it('records who downloaded the file in the audit log', async () => {
      const evidence = await upload();

      await service.download('b-1', evidence.id, adminUser);

      expect(audit.entries.at(-1)).toMatchObject({
        userId: adminUser.id,
        action: 'EVIDENCE_DOWNLOAD',
        entity: 'evidence',
        entityId: evidence.id,
        studentId: 'b-1',
        newValue: { version: 1, fileHash: evidence.fileHash },
      });
    });

    it('never serves a file changed on the disk', async () => {
      const evidence = await upload();
      storage.files.set(evidence.filePath, Buffer.from('%PDF-1.7 tampered'));

      await expect(
        service.download('b-1', evidence.id, adminUser),
      ).rejects.toThrow(InternalServerErrorException);
      expect(audit.entries.map((entry) => entry.action)).not.toContain(
        'EVIDENCE_DOWNLOAD',
      );
    });
  });

  it('stores the file under a random name in the IES folder', async () => {
    const evidence = await upload();

    expect(evidence).toMatchObject({
      beneficiaryId: 'b-1',
      iesId: 'ies-1',
      fileFormat: EvidenceFileFormat.PDF,
      sizeBytes: PDF.length,
      filePath: `SIM-900001/${evidence.id}.pdf`,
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
    // A new version is told apart by its number and the one it replaces.
    expect(audit.entries[0].newValue).toMatchObject({
      version: 1,
      previousEvidenceId: null,
      planId: null,
      interviewId: null,
      trackingRecordId: null,
    });
    expect(audit.transactions).toEqual([transactions.tx]);
  });

  it('stores a legacy Word document as .doc and serves it as such', async () => {
    const evidence = await upload({
      originalName: 'minutes.doc',
      mimeType: 'application/msword',
      content: legacyWordFile(),
    });

    expect(evidence).toMatchObject({
      fileFormat: EvidenceFileFormat.WORD,
      filePath: `SIM-900001/${evidence.id}.doc`,
    });
    await expect(
      service.download('b-1', evidence.id, adminUser),
    ).resolves.toMatchObject({
      fileName: `evidence-${evidence.id}.doc`,
      mimeType: 'application/msword',
    });
  });

  it('accepts an evidence without a comment and rejects it with one', async () => {
    const accepted = await upload();
    const rejected = await upload();

    await expect(
      service.review('b-1', accepted.id, 'ACCEPTED', null, adminUser),
    ).resolves.toMatchObject({ status: 'ACCEPTED', reviewComment: null });
    await expect(
      service.review('b-1', rejected.id, 'REJECTED', 'Blurry', adminUser),
    ).resolves.toMatchObject({ status: 'REJECTED', reviewComment: 'Blurry' });
    expect(audit.entries.slice(-2)).toMatchObject([
      { action: 'UPDATE', entityId: accepted.id, reason: null },
      { action: 'UPDATE', entityId: rejected.id, reason: 'Blurry' },
    ]);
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
