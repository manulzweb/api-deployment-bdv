import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const prismaCli = createRequire(import.meta.url).resolve(
  'prisma/build/index.js',
);

/** Runs the repository's Prisma CLI with the current Node executable. */
export function runPrismaCli(
  args: string[],
  options: { cwd?: string; env?: NodeJS.ProcessEnv } = {},
): string {
  return execFileSync(process.execPath, [prismaCli, ...args], {
    cwd: options.cwd,
    env: options.env ?? process.env,
    encoding: 'utf8',
    stdio: 'pipe',
  });
}
