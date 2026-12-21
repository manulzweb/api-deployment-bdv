/** Row number of an imported row → id of the beneficiary it created. */
export type ImportProgress = Record<string, string>;

export interface ImportOperationKey {
  scope: string;
  userId: string;
  key: string;
}

export interface ImportOperation {
  id: string;
  requestHash: string;
  status: 'PROCESSING' | 'COMPLETED' | 'FAILED';
  response: unknown;
  progress: ImportProgress;
  updatedAt: Date;
}

export abstract class ImportOperationDao {
  /** Deletes the expired ones; then reserves the key, or answers who holds it. */
  abstract reserve(
    key: ImportOperationKey,
    requestHash: string,
  ): Promise<{ created: boolean; operation: ImportOperation }>;
  /** Takes over a failed or abandoned operation; false when another did. */
  abstract takeOver(operation: ImportOperation): Promise<boolean>;
  abstract saveProgress(id: string, progress: ImportProgress): Promise<void>;
  abstract complete(id: string, response: object): Promise<void>;
  abstract fail(id: string): Promise<void>;
}
