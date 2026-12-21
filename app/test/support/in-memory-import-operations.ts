import {
  ImportOperationDao,
  type ImportOperation,
  type ImportOperationKey,
  type ImportProgress,
} from '../../src/modules/beneficiaries/dao/import-operation.dao.js';

export class InMemoryImportOperationDao extends ImportOperationDao {
  private readonly operations = new Map<string, ImportOperation>();

  async reserve(key: ImportOperationKey, requestHash: string) {
    const id = `${key.scope}:${key.userId}:${key.key}`;
    const found = this.operations.get(id);
    if (found) return { created: false, operation: found };
    const operation: ImportOperation = {
      id,
      requestHash,
      status: 'PROCESSING',
      response: null,
      progress: {},
      updatedAt: new Date(),
    };
    this.operations.set(id, operation);
    return { created: true, operation };
  }

  async takeOver(operation: ImportOperation) {
    operation.status = 'PROCESSING';
    return true;
  }

  async saveProgress(id: string, progress: ImportProgress) {
    this.operations.get(id)!.progress = { ...progress };
  }

  async complete(id: string, response: object) {
    Object.assign(this.operations.get(id)!, { status: 'COMPLETED', response });
  }

  async fail(id: string) {
    this.operations.get(id)!.status = 'FAILED';
  }
}
