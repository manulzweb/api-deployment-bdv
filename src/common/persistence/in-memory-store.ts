import { randomUUID } from 'node:crypto';

export interface StoredRecord {
  id: string;
  createdAt: Date;
  updatedAt: Date;
}

type NewRecord<T extends StoredRecord> = Omit<T, keyof StoredRecord>;

/** Interim storage that isolates callers from its records by copying them. */
export class InMemoryStore<T extends StoredRecord> {
  private readonly records = new Map<string, T>();

  insert(data: NewRecord<T>): T {
    const now = new Date();
    const record = {
      ...data,
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
    } as T;
    return this.save(record);
  }

  /** Applies the defined values of `changes`; `undefined` keeps the current one. */
  update(id: string, changes: Partial<NewRecord<T>>): T {
    const current = this.records.get(id);
    if (!current) throw new Error(`Record ${id} does not exist.`);

    const definedChanges = Object.fromEntries(
      Object.entries(changes).filter(([, value]) => value !== undefined),
    );
    return this.save({ ...current, ...definedChanges, updatedAt: new Date() });
  }

  find(matches: (record: T) => boolean): T | null {
    return this.filter(matches)[0] ?? null;
  }

  filter(matches: (record: T) => boolean): T[] {
    return structuredClone([...this.records.values()].filter(matches));
  }

  private save(record: T): T {
    this.records.set(record.id, structuredClone(record));
    return structuredClone(record);
  }
}
