import { readdirSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/* Which way the folders of src/ may depend on each other. */

const SOURCE_ROOT = new URL('../../src/', import.meta.url);

/** Imports of the files under `folder` that resolve inside `forbidden`. */
function importsFrom(folder: string, forbidden: string): string[] {
  const root = new URL(`${folder}/`, SOURCE_ROOT);
  return readdirSync(root, { recursive: true, encoding: 'utf8' })
    .map((file) => file.replaceAll('\\', '/'))
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
    .flatMap((file) => {
      const source = readFileSync(new URL(file, root), 'utf8');
      return ts
        .preProcessFile(source)
        .importedFiles.map(({ fileName }) => fileName)
        .filter((specifier) => specifier.startsWith('.'))
        .map((specifier) => posix.join(folder, posix.dirname(file), specifier))
        .filter((target) => target.startsWith(`${forbidden}/`))
        .map((target) => `${folder}/${file} -> ${target}`);
    });
}

describe('dependency rules', () => {
  it.each([
    ['common', 'modules'],
    ['common', 'worker'],
    ['config', 'modules'],
    ['modules', 'worker'],
    ['database', 'worker'],
  ])('%s does not import from %s', (folder, forbidden) => {
    expect(importsFrom(folder, forbidden)).toEqual([]);
  });
});
