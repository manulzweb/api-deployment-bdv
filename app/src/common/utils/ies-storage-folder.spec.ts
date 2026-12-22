import { describe, expect, it } from 'vitest';
import { iesStorageFolder } from './ies-storage-folder.js';

describe('iesStorageFolder', () => {
  it('names the folder after the NIT in upper case', () => {
    expect(iesStorageFolder('890.102.257-3')).toBe('890.102.257-3');
    expect(iesStorageFolder('sim-900001')).toBe('SIM-900001');
  });

  it.each(['../etc', '..', 'a/b', 'a\\b', '.hidden', 'a..b', '', 'a b'])(
    'refuses "%s", which could leave the storage',
    (taxId) => {
      expect(() => iesStorageFolder(taxId)).toThrow(/cannot name/);
    },
  );
});
