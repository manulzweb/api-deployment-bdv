/**
 * Test data seed (specs/seeders.md). For development and test databases only.
 *
 *   SEED_PASSWORD=... npx prisma db seed
 *
 * - Refuses to run when NODE_ENV is "production".
 * - Idempotent: every row is found by a business key (email, tax id, period
 *   code, document number, model code) and inserted or updated.
 * - Passwords are hashed like better-auth does and come from SEED_PASSWORD.
 * - Does not write to audit_logs.
 * - Creates the schema of each test IES with scripts/migrate-tenants.ts and
 *   puts the beneficiaries there (public.beneficiary_index follows by trigger).
 *
 * It uses `pg` and plain SQL so it runs with `node` (type stripping) without
 * a build step.
 */
import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import pg from 'pg';
import type { PoolClient } from 'pg';

const DATABASE_URL = process.env['DATABASE_URL'];
const SEED_PASSWORD = process.env['SEED_PASSWORD'];

if (process.env['NODE_ENV'] === 'production') {
  throw new Error('The test seed must not run in production.');
}
if (!DATABASE_URL) {
  throw new Error('DATABASE_URL is required.');
}
if (!SEED_PASSWORD || SEED_PASSWORD.length < 8) {
  throw new Error('SEED_PASSWORD is required (at least 8 characters).');
}

interface SeedUser {
  email: string;
  name: string;
  role: 'ADMIN' | 'SUPERVISOR' | 'IES_OPERATOR' | 'STUDENT';
  iesId?: string;
  studentId?: string;
}

async function upsertIes(
  db: PoolClient,
  name: string,
  taxId: string,
  schemaName: string,
  status: 'ACTIVE' | 'DRAFT',
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO ies (id, name, tax_id, schema_name, status, delegates_grading_model, contact_info, updated_at)
     VALUES ($1, $2, $3, $4, $5::"IesStatus", false, $6, now())
     ON CONFLICT ((lower(tax_id))) DO UPDATE
       SET name = EXCLUDED.name, status = EXCLUDED.status, updated_at = now()
     RETURNING id`,
    [
      randomUUID(),
      name,
      taxId,
      schemaName,
      status,
      JSON.stringify({ email: 'contact@example.com' }),
    ],
  );
  return rows[0]!.id;
}

async function upsertProgram(db: PoolClient, iesId: string): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO programs (id, ies_id, name, duration_semesters, schedule, updated_at)
     VALUES ($1, $2, 'Systems Engineering', 10, 'DAY', now())
     ON CONFLICT (ies_id, name, schedule) DO UPDATE SET updated_at = now()
     RETURNING id`,
    [randomUUID(), iesId],
  );
  return rows[0]!.id;
}

async function upsertPeriod(
  db: PoolClient,
  code: string,
  start: string,
  end: string,
  gradeDeadline: string,
  status: 'OPEN' | 'SCHEDULED',
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO academic_periods (id, code, start_date, end_date, grade_deadline, status, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6::"PeriodStatus", now())
     ON CONFLICT (code) DO UPDATE
       SET start_date = EXCLUDED.start_date, end_date = EXCLUDED.end_date,
           grade_deadline = EXCLUDED.grade_deadline, status = EXCLUDED.status,
           updated_at = now()
     RETURNING id`,
    [randomUUID(), code, start, end, gradeDeadline, status],
  );
  return rows[0]!.id;
}

async function upsertBeneficiary(
  db: PoolClient,
  schema: string,
  documentNumber: string,
  fullName: string,
  email: string,
  programId: string,
): Promise<string> {
  // `schema` comes from the constants of this file and matches ies_[a-z0-9_]+.
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO "${schema}".beneficiaries (id, full_name, document_number, email, phone,
       origin_school, program_id, current_semester, admission_date, cohort_year, updated_at)
     VALUES ($1, $2, $3, $4, '3000000000', 'Test School', $5, 1, '2026-02-01', 2026, now())
     ON CONFLICT (document_number) DO UPDATE
       SET full_name = EXCLUDED.full_name, email = EXCLUDED.email,
           program_id = EXCLUDED.program_id, updated_at = now()
     RETURNING id`,
    [randomUUID(), fullName, documentNumber, email, programId],
  );
  return rows[0]!.id;
}

/** User plus its better-auth credential account (accountId = user id). */
async function upsertUser(
  db: PoolClient,
  user: SeedUser,
  passwordHash: string,
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO "user" (id, name, email, "emailVerified", role, "iesId", "studentId")
     VALUES ($1, $2, $3, true, $4, $5, $6)
     ON CONFLICT (email) DO UPDATE
       SET name = EXCLUDED.name, role = EXCLUDED.role, "iesId" = EXCLUDED."iesId",
           "studentId" = EXCLUDED."studentId", "updatedAt" = now()
     RETURNING id`,
    [
      randomUUID(),
      user.name,
      user.email,
      user.role,
      user.iesId ?? null,
      user.studentId ?? null,
    ],
  );
  const userId = rows[0]!.id;
  const updated = await db.query(
    `UPDATE account SET password = $2, "updatedAt" = now()
     WHERE "userId" = $1 AND "providerId" = 'credential'`,
    [userId, passwordHash],
  );
  if (updated.rowCount === 0) {
    await db.query(
      `INSERT INTO account (id, "accountId", "providerId", "userId", password, "updatedAt")
       VALUES ($1, $2, 'credential', $2, $3, now())`,
      [randomUUID(), userId, passwordHash],
    );
  }
  return userId;
}

/** A published grading model version; left untouched if it already exists. */
async function upsertGradingModel(
  db: PoolClient,
  code: string,
  name: string,
  modelType: 'SINGLE_GRADE' | 'CUTOFFS',
  publishedById: string,
): Promise<string> {
  const model = await db.query<{ id: string }>(
    `INSERT INTO grading_models (id, code, name, model_type, updated_at)
     VALUES ($1, $2, $3, $4::"GradingModelType", now())
     ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, updated_at = now()
     RETURNING id`,
    [randomUUID(), code, name, modelType],
  );
  const modelId = model.rows[0]!.id;
  const existing = await db.query<{ id: string }>(
    'SELECT id FROM grading_model_versions WHERE grading_model_id = $1 AND version = 1',
    [modelId],
  );
  if (existing.rows[0]) return existing.rows[0].id;

  const versionId = randomUUID();
  await db.query(
    `INSERT INTO grading_model_versions (id, grading_model_id, version, scale_min, scale_max,
       decimals, passing_grade, risk_threshold, periodicity, updated_at)
     VALUES ($1, $2, 1, 0, 5, 1, 3, 3.3, 'SEMIANNUAL', now())`,
    [versionId, modelId],
  );
  const components =
    modelType === 'CUTOFFS'
      ? [
          ['Cutoff 1', 30],
          ['Cutoff 2', 30],
          ['Cutoff 3', 40],
        ]
      : [
          ['Grade 1', null],
          ['Grade 2', null],
          ['Grade 3', null],
        ];
  if (modelType === 'CUTOFFS') {
    await db.query(
      `INSERT INTO cutoff_configs (version_id, cutoff_count, grade_type, updated_at)
       VALUES ($1, 3, 'WEIGHTED', now())`,
      [versionId],
    );
  } else {
    await db.query(
      `INSERT INTO single_grade_configs (version_id, mode, grade_count, average_type, updated_at)
       VALUES ($1, 'AVERAGE', 3, 'SIMPLE', now())`,
      [versionId],
    );
  }
  for (const [index, [componentName, weight]] of components.entries()) {
    await db.query(
      `INSERT INTO grading_model_components (id, version_id, position, name, weight_pct, updated_at)
       VALUES ($1, $2, $3, $4, $5, now())`,
      [randomUUID(), versionId, index + 1, componentName, weight],
    );
  }
  // Published last: the database rejects an incomplete published version.
  await db.query(
    `UPDATE grading_model_versions
     SET status = 'PUBLISHED', published_by_id = $2, published_at = now(), updated_at = now()
     WHERE id = $1`,
    [versionId, publishedById],
  );
  return versionId;
}

const ACTIVE_SCHEMA = 'ies_demo_active';
const DRAFT_SCHEMA = 'ies_demo_draft';

interface SharedData {
  activeIes: string;
  activeProgram: string;
}

/** Shared data in "public": IES, programs, periods, staff and grading models. */
async function seedShared(
  db: PoolClient,
  passwordHash: string,
): Promise<SharedData> {
  const activeIes = await upsertIes(
    db,
    'Test University (active)',
    '900000001-1',
    ACTIVE_SCHEMA,
    'ACTIVE',
  );
  const draftIes = await upsertIes(
    db,
    'Test University (draft)',
    '900000002-2',
    DRAFT_SCHEMA,
    'DRAFT',
  );
  const activeProgram = await upsertProgram(db, activeIes);
  await upsertProgram(db, draftIes);

  const openPeriod = await upsertPeriod(
    db,
    '2026-2',
    '2026-07-15T00:00:00Z',
    '2026-12-31T23:59:59Z',
    '2026-12-20T23:59:59Z',
    'OPEN',
  );
  await upsertPeriod(
    db,
    '2027-1',
    '2027-01-25T00:00:00Z',
    '2027-06-30T23:59:59Z',
    '2027-06-15T23:59:59Z',
    'SCHEDULED',
  );

  const adminId = await upsertUser(
    db,
    { email: 'admin@example.com', name: 'Test Admin', role: 'ADMIN' },
    passwordHash,
  );
  await upsertUser(
    db,
    {
      email: 'supervisor@example.com',
      name: 'Test Supervisor',
      role: 'SUPERVISOR',
    },
    passwordHash,
  );
  await upsertUser(
    db,
    {
      email: 'operator.active@example.com',
      name: 'Operator Active IES',
      role: 'IES_OPERATOR',
      iesId: activeIes,
    },
    passwordHash,
  );
  await upsertUser(
    db,
    {
      email: 'operator.draft@example.com',
      name: 'Operator Draft IES',
      role: 'IES_OPERATOR',
      iesId: draftIes,
    },
    passwordHash,
  );

  await upsertGradingModel(
    db,
    'SINGLE_GRADE_AVERAGE_3',
    'Average of 3 grades',
    'SINGLE_GRADE',
    adminId,
  );
  const cutoffsVersion = await upsertGradingModel(
    db,
    'CUTOFFS_3_WEIGHTED',
    '3 weighted cutoffs',
    'CUTOFFS',
    adminId,
  );
  await db.query(
    `INSERT INTO ies_grading_models (id, ies_id, version_id, from_period_id, registered_by_id)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (ies_id, program_id, from_period_id) DO NOTHING`,
    [randomUUID(), activeIes, cutoffsVersion, openPeriod, adminId],
  );
  return { activeIes, activeProgram };
}

/** Two beneficiaries of the active IES, in its schema, with their users. */
async function seedStudents(
  db: PoolClient,
  passwordHash: string,
  { activeIes, activeProgram }: SharedData,
): Promise<void> {
  for (const n of [1, 2]) {
    const email = `student${n}@example.com`;
    const fullName = `Test Student ${n}`;
    const studentId = await upsertBeneficiary(
      db,
      ACTIVE_SCHEMA,
      `100000000${n}`,
      fullName,
      email,
      activeProgram,
    );
    await upsertUser(
      db,
      { email, name: fullName, role: 'STUDENT', iesId: activeIes, studentId },
      passwordHash,
    );
  }
}

async function inTransaction<T>(
  db: PoolClient,
  work: () => Promise<T>,
): Promise<T> {
  await db.query('BEGIN');
  try {
    const result = await work();
    await db.query('COMMIT');
    return result;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
}

const pool = new pg.Pool({ connectionString: DATABASE_URL });
const client = await pool.connect();
try {
  const passwordHash = await hashPassword(SEED_PASSWORD);
  const shared = await inTransaction(client, () =>
    seedShared(client, passwordHash),
  );
  // Creates or migrates the schema of each test IES.
  execFileSync(process.execPath, ['scripts/migrate-tenants.ts'], {
    stdio: 'inherit',
  });
  await inTransaction(client, () => seedStudents(client, passwordHash, shared));
  console.log('Seed completed.');
} finally {
  client.release();
  await pool.end();
}
