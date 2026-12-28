import { readdirSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/*
 * Boundaries between the feature modules. Each list holds the violations that
 * existed when the rule was added: the test fails on a new one, and also when
 * one is fixed and left in its list. The lists only shrink.
 */

/** Dependencies that are part of a cycle between modules. */
const KNOWN_CYCLE_DEPENDENCIES = [
  'academic-periods -> ies',
  'grading-models -> academic-periods',
  'grading-models -> ies',
  'ies -> grading-models',
];

/** Domain files that know about persistence. */
const KNOWN_DOMAIN_LEAKS = [
  'modules/academic-tracking/academic-tracking.types.ts -> generated/prisma/enums',
  'modules/academic-tracking/rules/cutoff-grade-values.ts -> modules/academic-tracking/dao/tracking-record.dao',
  'modules/academic-tracking/rules/grade-calculator.ts -> generated/prisma/client',
  'modules/academic-tracking/rules/tracking-detail.ts -> modules/academic-tracking/dao/tracking-record.dao',
  'modules/academic-tracking/rules/tracking-validation.rules.ts -> generated/prisma/client',
  'modules/beneficiaries/beneficiaries.types.ts -> generated/prisma-tenant/client',
  'modules/promotions/rules/promotion-evaluator.rules.ts -> generated/prisma/client',
  'modules/promotions/rules/promotion-selection.ts -> modules/promotions/dao/promotion.dao',
  'modules/risk/rules/collect-signals.ts -> generated/prisma-tenant/enums',
];

/** Imports of the data layer of another module. */
const KNOWN_FOREIGN_DAO_IMPORTS = [
  'modules/notifications/alert-sweep.module.ts -> modules/academic-periods/dao/academic-period.dao',
  'modules/notifications/alert-sweep.module.ts -> modules/academic-periods/dao/prisma-academic-period.dao',
];

const SOURCE_ROOT = new URL('../../src/', import.meta.url);
const DOMAIN_FILE = /\/(rules|entities)\/|\.(types|errors)\.ts$/;
const PERSISTENCE = /^(database|generated)\/|\/dao\/|\.controller$/;
const PERSISTENCE_PACKAGE = /^(@prisma\/|bullmq|redis)/;

interface Import {
  from: string;
  /** Path under src/ without extension, or the name of a package. */
  to: string;
}

function resolve(from: string, specifier: string): string {
  if (!specifier.startsWith('.')) return specifier;
  return posix.join(posix.dirname(from), specifier).replace(/\.js$/, '');
}

function readImports(): Import[] {
  return readdirSync(SOURCE_ROOT, { recursive: true, encoding: 'utf8' })
    .map((file) => file.replaceAll('\\', '/'))
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
    .filter((file) => !file.startsWith('generated/'))
    .flatMap((from) => {
      const source = readFileSync(new URL(from, SOURCE_ROOT), 'utf8');
      return ts.preProcessFile(source).importedFiles.map(({ fileName }) => ({
        from,
        to: resolve(from, fileName),
      }));
    });
}

function moduleOf(path: string): string | undefined {
  const [root, name] = path.split('/');
  return root === 'modules' ? name : undefined;
}

function moduleGraph(imports: Import[]): Map<string, Set<string>> {
  const graph = new Map<string, Set<string>>();
  for (const { from, to } of imports) {
    const source = moduleOf(from);
    const target = moduleOf(to);
    if (!source || !target || source === target) continue;
    graph.set(source, (graph.get(source) ?? new Set()).add(target));
  }
  return graph;
}

function reaches(
  graph: Map<string, Set<string>>,
  start: string,
  goal: string,
): boolean {
  const seen = new Set<string>();
  const pending = [start];
  for (let next = pending.pop(); next; next = pending.pop()) {
    if (next === goal) return true;
    if (seen.has(next)) continue;
    seen.add(next);
    pending.push(...(graph.get(next) ?? []));
  }
  return false;
}

/** A dependency is part of a cycle when its target leads back to its source. */
function cyclicDependencies(graph: Map<string, Set<string>>): string[] {
  return [...graph].flatMap(([source, targets]) =>
    [...targets]
      .filter((target) => reaches(graph, target, source))
      .map((target) => `${source} -> ${target}`),
  );
}

function describeImports(imports: Import[]): string[] {
  return [...new Set(imports.map(({ from, to }) => `${from} -> ${to}`))].sort();
}

const imports = readImports();

describe('module boundaries', () => {
  it('reads the sources', () => {
    expect(imports.length).toBeGreaterThan(0);
  });

  it('adds no cycle between modules', () => {
    expect(cyclicDependencies(moduleGraph(imports)).sort()).toEqual(
      KNOWN_CYCLE_DEPENDENCIES,
    );
  });

  it('keeps the domain files away from persistence', () => {
    const leaks = imports.filter(
      ({ from, to }) =>
        DOMAIN_FILE.test(from) &&
        (PERSISTENCE.test(to) || PERSISTENCE_PACKAGE.test(to)),
    );

    expect(describeImports(leaks)).toEqual(KNOWN_DOMAIN_LEAKS);
  });

  it('keeps the data layer of each module private', () => {
    const foreign = imports.filter(({ from, to }) => {
      const source = moduleOf(from);
      const target = moduleOf(to);
      return source && target && source !== target && to.includes('/dao/');
    });

    expect(describeImports(foreign)).toEqual(KNOWN_FOREIGN_DAO_IMPORTS);
  });
});
