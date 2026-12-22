/**
 * Characters a NIT may use: letters, digits, dots and hyphens, starting with
 * a letter or digit. The same rule validates the NIT when an IES is created,
 * so it can always name a folder.
 */
export const NIT_PATTERN = /^[A-Za-z0-9][A-Za-z0-9.-]*$/;

/** Thrown when a NIT stored before the current rule cannot name a folder. */
export class InvalidStorageFolderError extends Error {
  constructor(readonly taxId: string) {
    super(`Tax id "${taxId}" cannot name a storage folder.`);
    this.name = InvalidStorageFolderError.name;
  }
}

/**
 * Name of the storage folder of an IES: its NIT in upper case, the way the
 * database stores it.
 *
 * @throws InvalidStorageFolderError when the NIT cannot name a folder safely.
 */
export function iesStorageFolder(taxId: string): string {
  const folder = taxId.toUpperCase();
  if (!NIT_PATTERN.test(folder) || folder.includes('..')) {
    throw new InvalidStorageFolderError(taxId);
  }
  return folder;
}
