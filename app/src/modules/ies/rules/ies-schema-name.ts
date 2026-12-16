/** Builds the internal tenant schema name from a normalized IES name and suffix. */
export function buildIesSchemaName(name: string, randomSuffix: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 31)
    .replace(/_+$/g, '');
  const base = slug.length >= 2 ? slug : 'ies';
  const suffix = randomSuffix
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 8);
  return `ies_${base}_${suffix}`;
}
