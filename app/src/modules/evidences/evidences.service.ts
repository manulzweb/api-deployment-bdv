import { createHash, randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { AuthUser } from '../../common/decorators/index.js';
import type { Page } from '../../common/dto/page.js';
import type { EvidenceFileFormat } from '../../common/enums/index.js';
import { AuditLogger } from '../../common/ports/audit-logger.js';
import {
  FileStorage,
  StoredFileNotFoundError,
  type StoredFileRef,
} from '../../common/ports/file-storage.js';
import {
  MalwareScanner,
  MalwareScannerUnavailableError,
} from '../../common/ports/malware-scanner.js';
import { TenantTransactionRunner } from '../../common/ports/tenant-transaction-runner.js';
import type { Transaction } from '../../common/ports/transaction-runner.js';
import { toPage } from '../../common/utils/to-page.js';
import { BeneficiaryDirectory } from './beneficiary-directory.js';
import { EvidenceDao } from './dao/evidence.dao.js';
import type { EvidenceQueryDto } from './dto/evidence-query.dto.js';
import type { UploadEvidenceDto } from './dto/upload-evidence.dto.js';
import type { Evidence, EvidenceDownload } from './evidences.types.js';
import { IesFolderDirectory } from './ies-folder-directory.js';
import { PeriodDirectory } from './period-directory.js';
import {
  checkEvidenceFile,
  storedFileType,
  type UploadedEvidenceFile,
} from './rules/evidence-file.js';

const AUDIT_ENTITY = 'evidence';

/** What an upload brings: the form fields and the file. */
export interface EvidenceUpload {
  beneficiaryId: string;
  dto: UploadEvidenceDto;
  file: UploadedEvidenceFile;
}

/**
 * Evidence files of the beneficiaries. The files live in the private storage,
 * in the folder of the IES, under a random name; the client reaches them only
 * through this service, by the id of an evidence of a beneficiary in its scope.
 * Anything else answers 404, so ids cannot be probed.
 */
@Injectable()
export class EvidencesService {
  private readonly logger = new Logger(EvidencesService.name);

  constructor(
    private readonly evidenceDao: EvidenceDao,
    private readonly transactions: TenantTransactionRunner,
    private readonly audit: AuditLogger,
    private readonly storage: FileStorage,
    private readonly beneficiaries: BeneficiaryDirectory,
    private readonly periods: PeriodDirectory,
    private readonly iesFolders: IesFolderDirectory,
    private readonly scanner: MalwareScanner,
  ) {}

  /**
   * Checks the file (type, content and malware) before anything is written,
   * then stores the file and its record. If the record fails, the file is
   * deleted again, so a file never stays without its evidence.
   */
  async upload(
    { beneficiaryId, dto, file }: EvidenceUpload,
    user: AuthUser,
  ): Promise<Evidence> {
    // The scope goes first: only a user who reaches the beneficiary gets
    // the content of the file parsed.
    const owner = await this.beneficiaries.findAccessible(beneficiaryId, user);
    const { format, storedExtension } = assertAllowedFile(file);
    await this.periods.assertExists(dto.periodId);
    await this.assertNoMalware(file.content, beneficiaryId, user);

    const id = randomUUID();
    const stored: StoredFileRef = {
      folder: await this.iesFolders.folderOf(owner.iesId),
      name: `${id}.${storedExtension}`,
    };
    await this.storage.write(stored, file.content);

    try {
      return await this.transactions.run(owner.iesId, (tx) =>
        this.insert(
          {
            id,
            beneficiaryId,
            iesId: owner.iesId,
            dto,
            stored,
            format,
            content: file.content,
          },
          user,
          tx,
        ),
      );
    } catch (error) {
      await this.discard(stored);
      throw error;
    }
  }

  /** Lists the evidences of a beneficiary in the user's scope. */
  async findAll(
    beneficiaryId: string,
    { page, limit, periodId }: EvidenceQueryDto,
    user: AuthUser,
  ): Promise<Page<Evidence>> {
    const owner = await this.beneficiaries.findAccessible(beneficiaryId, user);
    const { data, total } = await this.evidenceDao.findAll(
      { iesId: owner.iesId, beneficiaryId: owner.id, periodId },
      { page, limit },
    );
    return toPage(data, total, { page, limit });
  }

  async findOne(
    beneficiaryId: string,
    evidenceId: string,
    user: AuthUser,
  ): Promise<Evidence> {
    const owner = await this.beneficiaries.findAccessible(beneficiaryId, user);
    const evidence = await this.evidenceDao.findById(owner.iesId, evidenceId);
    if (!evidence || evidence.beneficiaryId !== owner.id) {
      throw evidenceNotFound(evidenceId);
    }
    return evidence;
  }

  async review(
    beneficiaryId: string,
    evidenceId: string,
    status: 'ACCEPTED' | 'REJECTED',
    comment: string | null,
    user: AuthUser,
  ): Promise<Evidence> {
    const owner = await this.beneficiaries.findAccessible(beneficiaryId, user);
    return this.transactions.run(owner.iesId, async (tx) => {
      const updated = await this.evidenceDao.review(
        owner.iesId,
        evidenceId,
        beneficiaryId,
        status,
        comment,
        user.id,
        tx,
      );
      if (!updated) throw evidenceNotFound(evidenceId);
      await this.audit.record(
        {
          userId: user.id,
          action: 'UPDATE',
          entity: AUDIT_ENTITY,
          entityId: evidenceId,
          iesId: owner.iesId,
          studentId: beneficiaryId,
          oldValue: { status: 'PENDING' },
          newValue: { status },
          reason: comment,
        },
        tx,
      );
      return updated;
    });
  }

  /** Opens the file of an evidence to stream it to the client. */
  async download(
    beneficiaryId: string,
    evidenceId: string,
    user: AuthUser,
  ): Promise<EvidenceDownload> {
    const evidence = await this.findOne(beneficiaryId, evidenceId, user);
    const { extension, mimeType } = storedFileType(
      toStoredFile(evidence.filePath).name,
      evidence.fileFormat,
    );
    const content = await this.readVerified(evidence);

    // Who read which personal document stays in the audit log.
    await this.transactions.run(evidence.iesId, (tx) =>
      this.audit.record(
        {
          userId: user.id,
          action: 'EVIDENCE_DOWNLOAD',
          entity: AUDIT_ENTITY,
          entityId: evidence.id,
          iesId: evidence.iesId,
          studentId: evidence.beneficiaryId,
          newValue: { version: evidence.version, fileHash: evidence.fileHash },
        },
        tx,
      ),
    );

    return {
      evidence,
      fileName: `evidence-${evidence.id}.${extension}`,
      mimeType,
      content: Readable.from([content]),
    };
  }

  /**
   * Refuses an infected file (400) and, when the scanner cannot answer, any
   * file (503): nothing is stored without a clean verdict.
   */
  private async assertNoMalware(
    content: Buffer,
    beneficiaryId: string,
    user: AuthUser,
  ): Promise<void> {
    let verdict;
    try {
      verdict = await this.scanner.scan(content);
    } catch (error) {
      if (!(error instanceof MalwareScannerUnavailableError)) throw error;
      this.logger.error(error.message);
      throw new ServiceUnavailableException(
        'Files cannot be checked for malware right now; try again later.',
      );
    }
    if (!verdict.clean) {
      this.logger.warn(
        `Malware "${verdict.signature}" refused in an upload of user ${user.id} for beneficiary ${beneficiaryId}.`,
      );
      throw new BadRequestException(
        'The file contains malware and was not stored.',
      );
    }
  }

  /**
   * Reads the stored file and checks it against the SHA-256 saved at the
   * upload: a file changed on the disk is never served.
   */
  private async readVerified(evidence: Evidence): Promise<Buffer> {
    const content = await buffer(await this.openFile(evidence));
    const hash = createHash('sha256').update(content).digest('hex');
    if (hash !== evidence.fileHash) {
      this.logger.error(
        `The file of evidence ${evidence.id} does not match its SHA-256.`,
      );
      throw new InternalServerErrorException(
        'The stored file failed its integrity check.',
      );
    }
    return content;
  }

  private async insert(
    upload: {
      id: string;
      beneficiaryId: string;
      iesId: string;
      dto: UploadEvidenceDto;
      stored: StoredFileRef;
      format: EvidenceFileFormat;
      content: Buffer;
    },
    user: AuthUser,
    tx: Transaction,
  ): Promise<Evidence> {
    const { id, beneficiaryId, iesId, dto, stored, format, content } = upload;
    const created = await this.evidenceDao.create(
      {
        id,
        beneficiaryId,
        iesId,
        planId: dto.planId ?? null,
        interviewId: dto.interviewId ?? null,
        trackingRecordId: dto.trackingRecordId ?? null,
        previousEvidenceId: dto.previousEvidenceId ?? null,
        periodId: dto.periodId,
        evidenceType: dto.evidenceType,
        description: dto.description ?? null,
        filePath: `${stored.folder}/${stored.name}`,
        fileFormat: format,
        sizeBytes: content.length,
        fileHash: createHash('sha256').update(content).digest('hex'),
        uploadedById: user.id,
      },
      tx,
    );
    await this.audit.record(
      {
        userId: user.id,
        action: 'EVIDENCE_UPLOAD',
        entity: AUDIT_ENTITY,
        entityId: created.id,
        studentId: beneficiaryId,
        iesId,
        newValue: auditedUpload(created),
      },
      tx,
    );
    return created;
  }

  /** A record without its file is a fault of the server, logged as such. */
  private async openFile(evidence: Evidence) {
    try {
      return await this.storage.open(toStoredFile(evidence.filePath));
    } catch (error) {
      if (!(error instanceof StoredFileNotFoundError)) throw error;
      this.logger.error(`The file of evidence ${evidence.id} is missing.`);
      throw evidenceNotFound(evidence.id);
    }
  }

  /**
   * Deletes the file of an upload whose record failed. A failure here is
   * logged and not thrown: the client must see the error of the record.
   */
  private async discard(stored: StoredFileRef): Promise<void> {
    try {
      await this.storage.remove(stored);
    } catch (error) {
      this.logger.error(
        `Could not delete ${stored.folder}/${stored.name} after a failed upload.`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}

function assertAllowedFile(file: UploadedEvidenceFile): {
  format: EvidenceFileFormat;
  storedExtension: string;
} {
  const check = checkEvidenceFile(file);
  if (!check.valid) throw new BadRequestException(check.problem);
  return check;
}

function evidenceNotFound(id: string): NotFoundException {
  return new NotFoundException(`Evidence "${id}" does not exist.`);
}

/** "<folder>/<name>", as the upload stored it. */
function toStoredFile(filePath: string): StoredFileRef {
  const [folder, name, ...rest] = filePath.split('/');
  if (!folder || !name || rest.length > 0) {
    throw new Error(`Invalid stored file path "${filePath}".`);
  }
  return { folder, name };
}

/**
 * The audit log keeps the file data and what it is attached to, not its
 * content nor its path. A new version shows its number and the one it replaces.
 */
function auditedUpload(evidence: Evidence): object {
  return {
    id: evidence.id,
    periodId: evidence.periodId,
    planId: evidence.planId ?? null,
    interviewId: evidence.interviewId ?? null,
    trackingRecordId: evidence.trackingRecordId ?? null,
    previousEvidenceId: evidence.previousEvidenceId ?? null,
    version: evidence.version,
    evidenceType: evidence.evidenceType,
    fileFormat: evidence.fileFormat,
    sizeBytes: evidence.sizeBytes,
    fileHash: evidence.fileHash,
  };
}
