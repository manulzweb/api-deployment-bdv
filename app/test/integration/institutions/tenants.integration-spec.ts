// cspell:words regnamespace relkind relname relnamespace
import { execFile, execFileSync, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { type AddressInfo, connect, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import type { INestApplicationContext } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import pg from 'pg';
import {
  GenericContainer,
  type StartedTestContainer,
  Wait,
} from 'testcontainers';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { IesDataUnavailableException } from '../../../src/common/exceptions/ies-data-unavailable.exception.js';
import { ConsolidatedDataStatus } from '../../../src/common/ports/consolidated-data-status.js';
import { findTenantSchemasWithTable } from '../../../src/modules/promotions/dao/promotion-schemas.js';
import { TenantTransactionRunner } from '../../../src/common/ports/tenant-transaction-runner.js';
import type { Transaction } from '../../../src/common/ports/transaction-runner.js';
import { PrismaModule } from '../../../src/database/prisma.module.js';
import { runPrismaCli } from '../../helpers/prisma-cli.js';
import {
  IesSchemaNotFoundError,
  TenantPrismaService,
} from '../../../src/database/tenant-prisma.service.js';
import { iesMissingFromViews } from '../../../src/database/consolidated-views.js';
import { PrismaService } from '../../../src/database/prisma.service.js';
import type { Prisma } from '../../../src/generated/prisma-tenant/client.js';
import { ReportType } from '../../../src/common/enums/index.js';
import { PrismaPolicyDao } from '../../../src/modules/risk/dao/prisma-policy.dao.js';
import { PrismaReportDataDao } from '../../../src/modules/reports/dao/prisma-report-data.dao.js';
import { PrismaAcademicPeriodDao } from '../../../src/modules/academic-periods/dao/prisma-academic-period.dao.js';

const ROOT = resolve(import.meta.dirname, '../../..');
const NORTH = 'ies-north';
const SOUTH = 'ies-south';
const WITHOUT_SCHEMA = 'ies-draft';

let container: StartedTestContainer;
let databaseUrl: string;
let db: pg.Pool;
let app: INestApplicationContext;
let tenants: TenantPrismaService;
let transactions: TenantTransactionRunner;

/** Runs a repository script or the Prisma CLI against the test database. */
function run(args: string[], cwd = ROOT): string {
  return execFileSync(args[0], args.slice(1), {
    cwd,
    encoding: 'utf8',
    stdio: 'pipe',
    // The update check leaves a detached process that locks cwd on Windows.
    env: { ...process.env, DATABASE_URL: databaseUrl, CHECKPOINT_DISABLE: '1' },
  });
}

const tenantTx = (tx: Transaction) => tx as Prisma.TransactionClient;

function newBeneficiary(documentNumber: string, programId: string) {
  return {
    fullName: 'Test Beneficiary',
    documentNumber,
    email: `${documentNumber}@example.com`,
    phone: '3000000000',
    originSchool: 'Test School',
    programId,
    currentSemester: 1,
    admissionDate: new Date('2026-02-01'),
    cohortYear: 2026,
  };
}

/** Same statement shape the ADR prescribes for audit rows in a tenant transaction. */
function insertAuditRow(tx: Prisma.TransactionClient, entityId: string) {
  return tx.$executeRaw`
    INSERT INTO public.audit_logs (id, user_id, user_role, ies_id, action, entity, entity_id, new_value)
    VALUES (${randomBytes(8).toString('hex')}, 'test-user', 'ADMIN', ${NORTH},
            'CREATE'::public."AuditAction", 'beneficiary', ${entityId}, '{}'::jsonb)`;
}

/** Standard error of a command that must fail. */
function failureOutput(command: () => unknown): string {
  try {
    command();
  } catch (error) {
    return String((error as { stderr?: unknown }).stderr);
  }
  throw new Error('The command was expected to fail.');
}

async function count(sql: string, params: unknown[]): Promise<number> {
  const { rows } = await db.query<{ n: number }>(sql, params);
  return rows[0].n;
}

beforeAll(async () => {
  const password = randomBytes(16).toString('hex');
  container = await new GenericContainer('postgres:16-alpine')
    .withEnvironment({ POSTGRES_PASSWORD: password })
    .withExposedPorts(5432)
    .withWaitStrategy(
      Wait.forLogMessage('database system is ready to accept connections', 2),
    )
    .start();
  databaseUrl = `postgres://postgres:${password}@${container.getHost()}:${container.getMappedPort(5432)}/postgres`;
  db = new pg.Pool({ connectionString: databaseUrl });

  runPrismaCli(['migrate', 'deploy'], {
    cwd: ROOT,
    env: { ...process.env, DATABASE_URL: databaseUrl },
  });
  await db.query(
    `INSERT INTO public.ies (id, name, tax_id, schema_name, updated_at) VALUES
       ($1, 'North', '900000001', 'ies_test_north', now()),
       ($2, 'South', '900000002', 'ies_test_south', now()),
       ($3, 'Draft', '900000003', NULL, now())`,
    [NORTH, SOUTH, WITHOUT_SCHEMA],
  );
  await db.query(
    `INSERT INTO public.programs (id, ies_id, name, duration_semesters, schedule, updated_at) VALUES
       ('program-north', $1, 'North program', 10, 'DAY', now()),
       ('program-south', $2, 'South program', 10, 'DAY', now())`,
    [NORTH, SOUTH],
  );
  run(['node', 'scripts/migrate-tenants.ts']);

  const moduleRef = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        skipProcessEnv: true,
        load: [() => ({ DATABASE_URL: databaseUrl })],
      }),
      PrismaModule,
    ],
  }).compile();
  app = await moduleRef.init();
  tenants = app.get(TenantPrismaService);
  transactions = app.get(TenantTransactionRunner);
});

afterAll(async () => {
  await app?.close();
  await db?.end();
  await container?.stop();
});

describe('tenant schemas', () => {
  let northId: string;

  it('keeps a row written through one IES invisible from the other', async () => {
    const created = await transactions.run(NORTH, async (tx) => {
      const row = await tenantTx(tx).beneficiary.create({
        data: newBeneficiary('1000000001', 'program-north'),
      });
      await insertAuditRow(tenantTx(tx), row.id);
      return row;
    });
    northId = created.id;

    const north = await tenants.forIes(NORTH);
    const south = await tenants.forIes(SOUTH);
    expect(
      await north.beneficiary.findUnique({ where: { id: northId } }),
    ).not.toBeNull();
    expect(
      await south.beneficiary.findUnique({ where: { id: northId } }),
    ).toBeNull();
    expect(await south.beneficiary.count()).toBe(0);
    expect(
      await count(
        'SELECT count(*)::int AS n FROM ies_test_north.beneficiaries WHERE id = $1',
        [northId],
      ),
    ).toBe(1);
    expect(
      await count(
        'SELECT count(*)::int AS n FROM public.audit_logs WHERE entity_id = $1',
        [northId],
      ),
    ).toBe(1);
  });

  it('leaves nothing behind when the transaction throws', async () => {
    let attemptedId = '';
    const failing = transactions.run(NORTH, async (tx) => {
      const row = await tenantTx(tx).beneficiary.create({
        data: newBeneficiary('1000000002', 'program-north'),
      });
      attemptedId = row.id;
      await insertAuditRow(tenantTx(tx), row.id);
      throw new Error('work failed');
    });

    await expect(failing).rejects.toThrow('work failed');
    expect(attemptedId).not.toBe('');
    const north = await tenants.forIes(NORTH);
    expect(
      await north.beneficiary.findUnique({ where: { id: attemptedId } }),
    ).toBeNull();
    for (const table of ['public.audit_logs', 'public.beneficiary_index']) {
      const column = table.endsWith('audit_logs')
        ? 'entity_id'
        : 'beneficiary_id';
      expect(
        await count(
          `SELECT count(*)::int AS n FROM ${table} WHERE ${column} = $1`,
          [attemptedId],
        ),
      ).toBe(0);
    }
  });

  it('fills public.beneficiary_index from the tenant trigger', async () => {
    const { rows } = await db.query<{
      ies_id: string;
      document_number: string;
    }>(
      'SELECT ies_id, document_number FROM public.beneficiary_index WHERE beneficiary_id = $1',
      [northId],
    );

    expect(rows).toEqual([{ ies_id: NORTH, document_number: '1000000001' }]);
  });

  it('resolves the IES of a beneficiary', async () => {
    await expect(tenants.findIesIdOfBeneficiary(northId)).resolves.toBe(NORTH);
    await expect(tenants.findIesIdOfBeneficiary('unknown')).resolves.toBeNull();
  });

  it('rejects an IES without schema with the typed error', async () => {
    await expect(tenants.forIes(WITHOUT_SCHEMA)).rejects.toBeInstanceOf(
      IesSchemaNotFoundError,
    );
    await expect(
      transactions.run(WITHOUT_SCHEMA, () => Promise.resolve()),
    ).rejects.toThrow(`IES ${WITHOUT_SCHEMA} has no schema yet.`);
  });

  it('rejects an IES whose schema the migration job has not created', async () => {
    // Registered after the job ran, as the API does when it creates an IES.
    await db.query(
      `INSERT INTO public.ies (id, name, tax_id, schema_name, updated_at)
       VALUES ('ies-pending', 'Pending', '900000004', 'ies_test_pending', now())`,
    );

    await expect(tenants.forIes('ies-pending')).rejects.toThrow(
      new IesSchemaNotFoundError('ies-pending', 'has no schema yet'),
    );
  });
});

/**
 * Regression: a tenant migration that drops a column read by a public.v_*
 * view used to fail with 2BP01, because the views were only rebuilt after
 * the loop. Runs last: it changes the tenant schemas.
 */
describe('scripts/migrate-tenants.ts', () => {
  const project = mkdtempSync(join(tmpdir(), 'bdv-tenants-'));

  /** What the migrator reads, so a test can add migrations to a copy. */
  function copyProject(from: string, to: string): void {
    cpSync(
      join(from, 'prisma.tenant.config.ts'),
      join(to, 'prisma.tenant.config.ts'),
    );
    cpSync(join(from, 'prisma/tenant'), join(to, 'prisma/tenant'), {
      recursive: true,
    });
    symlinkSync(join(ROOT, 'node_modules'), join(to, 'node_modules'));
  }

  beforeAll(() => copyProject(ROOT, project));

  afterAll(() =>
    rmSync(project, { recursive: true, force: true, maxRetries: 20 }),
  );

  function addTenantMigration(name: string, sql: string): void {
    const dir = join(project, 'prisma/tenant/migrations', name);
    mkdirSync(dir);
    writeFileSync(join(dir, 'migration.sql'), sql);
  }

  const migrateTenants = () =>
    run(['node', join(ROOT, 'scripts/migrate-tenants.ts')], project);

  const checkTenants = () =>
    run(['node', join(ROOT, 'scripts/check-tenants.ts')], project);

  const migrateInBackground = (cwd: string, url = databaseUrl) =>
    promisify(execFile)('node', [join(ROOT, 'scripts/migrate-tenants.ts')], {
      cwd,
      env: {
        ...process.env,
        DATABASE_URL: url,
        CHECKPOINT_DISABLE: '1',
      },
    });

  const viewColumns = async () => {
    const { rows } = await db.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'v_beneficiaries'`,
    );
    return rows.map((row) => row.column_name);
  };

  /** Object id of each view: it changes when the view is created again. */
  const viewIds = async () => {
    const { rows } = await db.query<{ name: string; oid: number }>(
      `SELECT relname AS name, oid::int FROM pg_class
       WHERE relkind = 'v' AND relnamespace = 'public'::regnamespace
         AND relname LIKE 'v\\_%' ORDER BY relname`,
    );
    return Object.fromEntries(rows.map(({ name, oid }) => [name, oid]));
  };

  const missingIes = () => iesMissingFromViews(app.get(PrismaService));

  const unavailableIes = () =>
    app.get(ConsolidatedDataStatus).missingIes({ fresh: true });

  const pendingTracking = (iesId?: string) => {
    const prisma = app.get(PrismaService);
    return prisma.$transaction((tx) =>
      new PrismaAcademicPeriodDao(prisma).countPendingTracking(
        { periodId: 'any', iesId },
        tx,
      ),
    );
  };

  it('gives an installation without IES empty views until its first one', async () => {
    await db.query('CREATE DATABASE empty_install');
    const url = new URL(databaseUrl);
    url.pathname = '/empty_install';
    const env = {
      ...process.env,
      DATABASE_URL: url.toString(),
      CHECKPOINT_DISABLE: '1',
    };
    const empty = new pg.Pool({ connectionString: url.toString() });
    const migrate = () =>
      execFileSync(process.execPath, ['scripts/migrate-tenants.ts'], {
        cwd: ROOT,
        env,
        stdio: 'pipe',
      });
    const views = async () =>
      (
        await empty.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM information_schema.views
           WHERE table_schema = 'public' AND table_name LIKE 'v\\_%'`,
        )
      ).rows[0]?.n;
    try {
      runPrismaCli(['migrate', 'deploy'], { cwd: ROOT, env });
      migrate();

      expect(await views()).toBe(19);
      const none = await empty.query(
        'SELECT ies_id, status FROM public.v_beneficiaries',
      );
      expect(none.rows).toEqual([]);

      await empty.query(
        `INSERT INTO public.ies (id, name, tax_id, schema_name, updated_at)
         VALUES ('ies-first', 'First', '900000009', 'ies_test_first', now())`,
      );
      migrate();

      expect(await views()).toBe(19);
      const definition = await empty.query<{ sql: string }>(
        "SELECT pg_get_viewdef('public.v_beneficiaries') AS sql",
      );
      expect(definition.rows[0]?.sql).toContain('ies_test_first');
      expect(definition.rows[0]?.sql).not.toContain('bdv_template');
    } finally {
      await empty.end();
    }
  });

  it('leaves the views alone when no migration is pending', async () => {
    // The first run creates the schema of the IES registered by a test above.
    expect(migrateTenants()).toContain('Migrating ies_test_pending...');
    const before = await viewIds();
    expect(Object.keys(before)).toHaveLength(19);

    const output = migrateTenants();

    expect(output).not.toContain('Migrating');
    expect(output).toContain('3 IES schema(s) up to date; 0 migrated.');
    expect(await viewIds()).toEqual(before);
  });

  it('keeps the views in place while a new IES gets its schema', async () => {
    const before = await viewIds();
    await db.query(
      `INSERT INTO public.ies (id, name, tax_id, schema_name, updated_at)
       VALUES ('ies-new', 'New', '900000005', 'ies_test_new', now())`,
    );
    // Without this function the script can take nothing out nor rebuild.
    await db.query(
      'ALTER FUNCTION public.bdv_refresh_consolidated_views() RENAME TO bdv_refresh_off',
    );
    try {
      expect(migrateTenants).toThrow();
      expect(await viewIds()).toEqual(before);
      expect(await missingIes()).toEqual(['ies-new']);
      // Never provisioned: it holds no data and blocks no query.
      expect(await unavailableIes()).toEqual([]);
    } finally {
      await db.query(
        'ALTER FUNCTION public.bdv_refresh_off() RENAME TO bdv_refresh_consolidated_views',
      );
    }

    // The next pass has nothing to migrate and completes the views.
    expect(migrateTenants()).toContain('; 0 migrated.');
    expect(await missingIes()).toEqual([]);
  });

  it('adds the return of a plan to a schema that already has plans', async () => {
    const name = '20261228120000_condonation_plan_return';
    const previous = mkdtempSync(join(tmpdir(), 'bdv-before-return-'));
    try {
      copyProject(ROOT, previous);
      rmSync(join(previous, 'prisma/tenant/migrations', name), {
        recursive: true,
      });
      await registerIes('test-return', '900000077-1');
      run(['node', join(ROOT, 'scripts/migrate-tenants.ts')], previous);
      const schema = 'ies_test_return';
      const statuses = async () =>
        (
          await db.query<{ status: string }>(
            `SELECT unnest(enum_range(NULL::${schema}."CondonationPlanStatus"))::text AS status`,
          )
        ).rows.map((row) => row.status);
      expect(await statuses()).not.toContain('RETURNED');
      // Only the plan matters: replica mode spares the rows it refers to.
      await db.query(`
        BEGIN;
        SET LOCAL session_replication_role = replica;
        INSERT INTO ${schema}.condonation_plans
          (id, beneficiary_id, period_id, modality, year, duration_value,
           duration_unit, intensity_hours, start_date, end_date, status,
           review_notes, rejection_count, created_by_id, updated_at)
        VALUES ('p-return', 'any', 'any', 'Volunteering', 2026, 6, 'MONTHS',
                80, '2026-01-01', '2026-06-30', 'REJECTED', 'Missing hours',
                1, 'any', now());
        COMMIT;`);

      migrateTenants();

      expect(await statuses()).toEqual(
        expect.arrayContaining(['RETURNED', 'CORRECTED']),
      );
      const plan = `SELECT status, review_notes, rejection_count
                      FROM public.v_condonation_plans WHERE id = 'p-return'`;
      expect((await db.query(plan)).rows).toEqual([
        {
          status: 'REJECTED',
          review_notes: 'Missing hours',
          rejection_count: 1,
        },
      ]);
      await db.query(
        `UPDATE ${schema}.condonation_plans SET status = 'RETURNED'`,
      );
      expect((await db.query(plan)).rows).toMatchObject([
        { status: 'RETURNED' },
      ]);
    } finally {
      rmSync(previous, { recursive: true, force: true, maxRetries: 20 });
    }
  });

  it('restores a view that disappeared', async () => {
    await db.query('DROP VIEW public.v_tracking_records');
    await expect(pendingTracking()).rejects.toThrow('temporarily unavailable');

    migrateTenants();

    expect(Object.keys(await viewIds())).toHaveLength(19);
    await expect(pendingTracking()).resolves.toBe(0);
  });

  it('gives up when a query holds a view and tries again later', async () => {
    await db.query('DROP VIEW public.v_alerts');
    const reader = await db.connect();
    try {
      await reader.query('BEGIN');
      await reader.query('SELECT count(*) FROM public.v_beneficiaries');

      expect(failureOutput(migrateTenants)).toContain('lock timeout');
      // The rest keep answering meanwhile.
      expect(await viewColumns()).toContain('ies_id');
    } finally {
      await reader.query('ROLLBACK');
      reader.release();
    }

    migrateTenants();
    expect(await viewIds()).toHaveProperty('v_alerts');
  });

  it('migrates a column that a consolidated view reads', async () => {
    expect(await viewColumns()).toContain('origin_school');
    // Not a consolidated view: the script must not drop it.
    await db.query(
      'CREATE VIEW public.north_names AS SELECT full_name FROM ies_test_north.beneficiaries',
    );
    addTenantMigration(
      '20990101000000_drop_origin_school',
      'ALTER TABLE "beneficiaries" DROP COLUMN "origin_school";',
    );

    migrateTenants();

    const columns = await viewColumns();
    expect(columns).toContain('ies_id');
    expect(columns).not.toContain('origin_school');
    expect(
      await count('SELECT count(*)::int AS n FROM public.v_beneficiaries', []),
    ).toBe(1);
    expect(
      await count('SELECT count(*)::int AS n FROM public.north_names', []),
    ).toBe(1);
  });

  it('makes an older watcher wait for the deploy that is migrating', async () => {
    // The image that is still running does not know the new migration.
    const older = mkdtempSync(join(tmpdir(), 'bdv-older-'));
    copyProject(project, older);
    addTenantMigration(
      '20990101500000_add_motto',
      'SELECT pg_sleep(8);\nALTER TABLE "beneficiaries" ADD COLUMN "motto" TEXT;',
    );
    try {
      const deploy = migrateInBackground(project);
      await expect
        .poll(missingIes, { timeout: 30_000, interval: 200 })
        .not.toEqual([]);

      await Promise.all([deploy, migrateInBackground(older)]);

      expect(await viewColumns()).toContain('motto');
      expect(await missingIes()).toEqual([]);
    } finally {
      rmSync(older, { recursive: true, force: true, maxRetries: 20 });
    }
  });

  /** Both streams of a run that succeeds: warnings go to stderr. */
  const migrationLog = () => {
    const result = spawnSync(
      'node',
      [join(ROOT, 'scripts/migrate-tenants.ts')],
      {
        cwd: project,
        encoding: 'utf8',
        env: {
          ...process.env,
          DATABASE_URL: databaseUrl,
          CHECKPOINT_DISABLE: '1',
        },
      },
    );
    expect(result.status, result.stderr).toBe(0);
    return result.stdout + result.stderr;
  };

  const provisioned = async (iesId: string) =>
    (await count(
      'SELECT count(*)::int AS n FROM public.ies WHERE id = $1 AND schema_provisioned_at IS NOT NULL',
      [iesId],
    )) === 1;

  it('leaves alone a schema that a newer version migrated', async () => {
    await db.query(
      `INSERT INTO ies_test_north._prisma_migrations
         (id, checksum, migration_name, finished_at, applied_steps_count)
       VALUES ('future', 'x', '29990101000000_future', now(), 1)`,
    );
    await db.query(
      'UPDATE public.ies SET schema_unavailable_since = now() WHERE id = $1',
      [NORTH],
    );
    try {
      expect(migrationLog()).toContain('newer version');
      expect(
        await count(
          'SELECT count(*)::int AS n FROM public.ies WHERE id = $1 AND schema_unavailable_since IS NOT NULL',
          [NORTH],
        ),
      ).toBe(1);
    } finally {
      await db.query(
        "DELETE FROM ies_test_north._prisma_migrations WHERE id = 'future'",
      );
    }
    migrateTenants();
    expect(await missingIes()).toEqual([]);
  });

  it('applies again a migration that was cut short', async () => {
    const name = '20990101600000_add_slogan';
    addTenantMigration(
      name,
      'ALTER TABLE "beneficiaries" ADD COLUMN "slogan" TEXT;',
    );
    // What a killed `migrate deploy` leaves: started, no end and no error.
    await db.query(
      `INSERT INTO ies_test_north._prisma_migrations
         (id, checksum, migration_name, applied_steps_count)
       VALUES ('cut', 'x', $1, 0)`,
      [name],
    );

    expect(migrationLog()).toContain('interrupted migration');

    expect(await viewColumns()).toContain('slogan');
    expect(await missingIes()).toEqual([]);
  });

  /** Runs the watcher like its container does and stops it afterwards. */
  async function withWatcher(
    intervalSeconds: number,
    work: () => Promise<void>,
  ): Promise<void> {
    // A temporary folder of its own: another run must not touch this file.
    const heartbeat = join(project, 'bdv-tenant-migrator.ok');
    rmSync(heartbeat, { force: true });
    const watcher = spawn('node', [join(ROOT, 'scripts/watch-tenants.ts')], {
      cwd: project,
      env: {
        ...process.env,
        DATABASE_URL: databaseUrl,
        TENANT_WATCH_INTERVAL_SECONDS: String(intervalSeconds),
        CHECKPOINT_DISABLE: '1',
        TMPDIR: project,
        TEMP: project,
        TMP: project,
      },
      stdio: 'ignore',
    });
    const exited = once(watcher, 'exit');
    try {
      // The first pass is over: what happens next is up to the test.
      await expect
        .poll(() => existsSync(heartbeat), { timeout: 60_000, interval: 200 })
        .toBe(true);
      await work();
    } finally {
      watcher.kill();
      await exited;
    }
  }

  async function registerIes(id: string, taxId: string): Promise<void> {
    await db.query(
      `INSERT INTO public.ies (id, name, tax_id, schema_name, updated_at)
       VALUES ($1::text, $1::text, $2, $3, now())`,
      [id, taxId, `ies_${id.replaceAll('-', '_')}`],
    );
  }

  const expectProvisioned = (iesId: string) =>
    expect
      .poll(() => provisioned(iesId), { timeout: 90_000, interval: 500 })
      .toBe(true);

  const listeners = () =>
    count(
      "SELECT count(*)::int AS n FROM pg_stat_activity WHERE query = 'LISTEN bdv_ies_schema'",
      [],
    );

  it('provisions a new IES as soon as it is registered', async () => {
    // The interval is far longer than the test: only the notice can wake it.
    await withWatcher(3600, async () => {
      await registerIes('ies-notice', '900000006');
      await expect(tenants.forIes('ies-notice')).rejects.toThrow(
        'has no schema yet',
      );

      await expectProvisioned('ies-notice');
      await expect(tenants.forIes('ies-notice')).resolves.toBeDefined();
    });
  });

  it('listens again at once when its connection is lost', async () => {
    await withWatcher(3600, async () => {
      await db.query(
        "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE query = 'LISTEN bdv_ies_schema'",
      );
      await expect.poll(listeners, { timeout: 30_000 }).toBe(1);

      await registerIes('ies-reconnect', '900000007');

      await expectProvisioned('ies-reconnect');
    });
  });

  it('provisions a new IES even when the notice never arrives', async () => {
    await db.query(
      'ALTER TABLE public.ies DISABLE TRIGGER ies_schema_requested',
    );
    try {
      await withWatcher(2, async () => {
        await registerIes('ies-silent', '900000008');

        await expectProvisioned('ies-silent');
      });
    } finally {
      await db.query(
        'ALTER TABLE public.ies ENABLE TRIGGER ies_schema_requested',
      );
    }
  });

  it('does not repeat by itself an interrupted migration that changes data', async () => {
    const name = '20990101700000_fill_slogan';
    addTenantMigration(name, `UPDATE "beneficiaries" SET "slogan" = 'x';`);
    await db.query(
      `INSERT INTO ies_test_north._prisma_migrations
         (id, checksum, migration_name, applied_steps_count)
       VALUES ('cut-data', 'x', $1, 0)`,
      [name],
    );
    try {
      expect(failureOutput(migrateTenants)).toContain('needs a person');
    } finally {
      await db.query(
        "DELETE FROM ies_test_north._prisma_migrations WHERE id = 'cut-data'",
      );
    }
    migrateTenants();
    expect(await missingIes()).toEqual([]);
  });

  it('says that it is waiting for another migrator', async () => {
    const holder = await db.connect();
    try {
      await holder.query(
        "SELECT pg_advisory_lock(hashtext('bdv:migrate-tenants'))",
      );
      const run = migrateInBackground(project);
      let warnings = '';
      run.child.stderr?.on('data', (chunk) => (warnings += String(chunk)));
      await expect
        .poll(() => warnings, { timeout: 30_000 })
        .toContain('Waiting for another migrator');
      await holder.query(
        "SELECT pg_advisory_unlock(hashtext('bdv:migrate-tenants'))",
      );

      await run;
    } finally {
      // Closing the session releases the lock even if the test failed.
      holder.release(true);
    }
  });

  /** Runs `work` with a URL whose connections take `delayMs` to open. */
  async function withSlowConnections(
    delayMs: number,
    work: (url: string) => Promise<void>,
  ): Promise<void> {
    const server = createServer((client) => {
      setTimeout(() => {
        const upstream = connect(
          container.getMappedPort(5432),
          container.getHost(),
        );
        // Either side may close first; the other one follows.
        client.on('error', () => upstream.destroy());
        upstream.on('error', () => client.destroy());
        client.pipe(upstream).pipe(client);
      }, delayMs);
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const url = new URL(databaseUrl);
    url.hostname = '127.0.0.1';
    url.port = String((server.address() as AddressInfo).port);
    try {
      await work(url.toString());
    } finally {
      server.close();
    }
  }

  // Prisma gives up after 5 s by default, and a busy server can take longer:
  // the IES was then left as failed although nothing was wrong with it.
  it('migrates an IES when the database is slow to accept connections', async () => {
    await registerIes('ies-slow', '900000009');

    await withSlowConnections(6_000, async (url) => {
      await migrateInBackground(project, url);
    });

    expect(await provisioned('ies-slow')).toBe(true);
  });

  it('keeps the views of a report as they were while it reads', async () => {
    const reports = new PrismaReportDataDao(app.get(PrismaService));
    const writer = await db.connect();
    try {
      await reports.runInSnapshot(async () => {
        await writer.query("SET lock_timeout = '300ms'");
        await expect(
          writer.query('SELECT public.bdv_refresh_consolidated_views()'),
        ).rejects.toThrow('lock timeout');
      });
    } finally {
      await writer.query('RESET lock_timeout');
      writer.release();
    }
  });

  it('leaves only the IES that fails out of the views', async () => {
    addTenantMigration(
      '20990102000000_fails_in_south',
      `ALTER TABLE "beneficiaries" ADD COLUMN "nickname" TEXT;
       SELECT 1 / (CASE WHEN current_schema() = 'ies_test_south' THEN 0 ELSE 1 END);`,
    );

    expect(failureOutput(migrateTenants)).toContain(
      'Left out of the views: ies_test_south.',
    );
    // Its own code: the deployment goes on for the others and then fails.
    expect(migrateTenants).toThrow(expect.objectContaining({ status: 3 }));

    // The others have the new column and their data; the failed one is named.
    expect(await viewColumns()).toContain('nickname');
    expect(
      await count(
        'SELECT count(*)::int AS n FROM public.v_beneficiaries WHERE ies_id = $1',
        [NORTH],
      ),
    ).toBe(1);
    expect(await missingIes()).toEqual([SOUTH]);
    expect(await unavailableIes()).toEqual([SOUTH]);
    // The failed one is closed to reads and writes; the others keep working.
    const tenants = app.get(TenantPrismaService);
    await expect(tenants.forIes(SOUTH)).rejects.toBeInstanceOf(
      IesDataUnavailableException,
    );
    await expect(tenants.forIes(NORTH)).resolves.toBeDefined();
    // A global operation must still choose it, to fail instead of skipping it.
    const targets = await findTenantSchemasWithTable(
      app.get(PrismaService),
      'promotion_evaluations',
      undefined,
      { onlyReadable: false },
    );
    expect(targets.map(({ id }) => id)).toContain(SOUTH);
    await expect(pendingTracking(SOUTH)).rejects.toThrow(SOUTH);
    await expect(pendingTracking()).rejects.toThrow(SOUTH);
    await expect(pendingTracking(NORTH)).resolves.toBe(0);

    // The risks of the failed one cannot be queued, and reports name it.
    const prisma = app.get(PrismaService);
    const queueRisks = (iesId: string | null) =>
      prisma.$transaction((tx) =>
        new PrismaPolicyDao(prisma).enqueue(iesId, tx),
      );
    await expect(queueRisks(null)).rejects.toThrow(SOUTH);
    await expect(queueRisks(NORTH)).resolves.toBe(0);
    const names = await prisma.$transaction((tx) =>
      new PrismaReportDataDao(prisma).filterNames(
        { reportType: ReportType.GRADES },
        tx,
      ),
    );
    expect(names.missingIes).toHaveLength(1);

    // The deployment check names it and fails.
    expect(failureOutput(checkTenants)).toContain('IES_MIGRATION_FAILED');

    // Retrying the failed one does not touch the views of the rest.
    const before = await viewIds();
    expect(migrateTenants).toThrow();
    expect(await viewIds()).toEqual(before);
  });

  it('reports the migration error when the views cannot be rebuilt', async () => {
    await db.query('DROP VIEW public.v_alerts');
    await db.query(
      'ALTER FUNCTION public.bdv_refresh_consolidated_views() RENAME TO bdv_refresh_off',
    );
    try {
      const stderr = failureOutput(migrateTenants);

      expect(stderr).toContain('Could not rebuild the consolidated views');
      // The error that ends the script is the failed migration, not the views.
      expect(stderr).toMatch(/Error: Command failed: .*migrate deploy/);
    } finally {
      await db.query(
        'ALTER FUNCTION public.bdv_refresh_off() RENAME TO bdv_refresh_consolidated_views',
      );
    }
  });
});
