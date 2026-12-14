import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import pg from 'pg';
import { GenericContainer, Wait } from 'testcontainers';
import { expect, it } from 'vitest';

const prismaCli = createRequire(import.meta.url).resolve(
  'prisma/build/index.js',
);

async function expectQueryError(
  pool: pg.Pool,
  sql: string,
  params: unknown[] = [],
): Promise<void> {
  await expect(pool.query(sql, params)).rejects.toThrow();
}

it('enforces database constraints, triggers, seed idempotency and consolidated views', async () => {
  const password = randomBytes(16).toString('hex');
  await using database = await new GenericContainer('postgres:16-alpine')
    .withEnvironment({ POSTGRES_PASSWORD: password })
    .withExposedPorts(5432)
    .withWaitStrategy(
      Wait.forLogMessage('database system is ready to accept connections', 2),
    )
    .start();

  const databaseUrl = `postgresql://postgres:${password}@${database.getHost()}:${database.getMappedPort(5432)}/postgres`;
  const commandEnv = {
    ...process.env,
    NODE_ENV: 'test',
    DATABASE_URL: databaseUrl,
    SEED_PASSWORD: 'TestSeedPassword123',
  };

  execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
    env: commandEnv,
    stdio: 'pipe',
  });
  execFileSync(process.execPath, ['prisma/seed.ts'], {
    env: commandEnv,
    stdio: 'pipe',
  });
  // Running the seed twice verifies full idempotency across public and tenant schemas.
  execFileSync(process.execPath, ['prisma/seed.ts'], {
    env: commandEnv,
    stdio: 'pipe',
  });

  const pool = new pg.Pool({ connectionString: databaseUrl });
  try {
    // All 18 consolidated views exist and expose seeded active IES data.
    const views = await pool.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.views
       WHERE table_schema = 'public' AND table_name LIKE 'v_%'
       ORDER BY table_name`,
    );
    expect(views.rows).toHaveLength(18);
    const consolidatedBeneficiaries = await pool.query<{
      document_number: string;
    }>(
      `SELECT document_number FROM public.v_beneficiaries ORDER BY document_number`,
    );
    expect(
      consolidatedBeneficiaries.rows.map((r) => r.document_number),
    ).toEqual(['1000000001', '1000000002']);

    // User foreign keys are enforced at the database level. The role check
    // belongs to the HU-21 migration.
    await expectQueryError(
      pool,
      `INSERT INTO "user" (id, name, email, role, "iesId") VALUES ($1, 'Missing IES', 'missing-ies@example.com', 'IES_OPERATOR', $2)`,
      [randomUUID(), randomUUID()],
    );
    await expectQueryError(
      pool,
      `INSERT INTO "user" (id, name, email, role, "studentId") VALUES ($1, 'Missing Student', 'missing-student@example.com', 'STUDENT', $2)`,
      [randomUUID(), randomUUID()],
    );

    // Public check constraints reject invalid deadlines, weights and form versions.
    await expectQueryError(
      pool,
      `INSERT INTO academic_periods (id, code, start_date, end_date, grade_deadline, updated_at)
       VALUES ($1, '2028-1', '2028-01-01T00:00:00Z', '2028-06-01T00:00:00Z', '2028-06-15T00:00:00Z', now())`,
      [randomUUID()],
    );
    await expectQueryError(
      pool,
      `INSERT INTO risk_rules (id, dimension, indicator, operator, value, level, weight, updated_at)
       VALUES ($1, 'ACADEMIC', 'grade', '<', 3.0, 'HIGH', 120, now())`,
      [randomUUID()],
    );
    await expectQueryError(
      pool,
      `INSERT INTO self_report_forms (id, version, questions) VALUES ($1, 0, '[]'::jsonb)`,
      [randomUUID()],
    );

    // Updating a beneficiary document preserves created_at and does not break user.studentId FK.
    const beforeSync = await pool.query<{
      beneficiary_id: string;
      created_at: Date;
    }>(
      `SELECT beneficiary_id, created_at FROM public.beneficiary_index WHERE document_number = '1000000001'`,
    );
    const targetBeneficiaryId = beforeSync.rows[0]?.beneficiary_id;
    expect(targetBeneficiaryId).toBeDefined();

    await pool.query(
      `UPDATE ies_demo_active.beneficiaries SET document_number = '1000000099' WHERE id = $1`,
      [targetBeneficiaryId],
    );
    const afterSync = await pool.query<{
      document_number: string;
      created_at: Date;
    }>(
      `SELECT document_number, created_at FROM public.beneficiary_index WHERE beneficiary_id = $1`,
      [targetBeneficiaryId],
    );
    expect(afterSync.rows[0]?.document_number).toBe('1000000099');
    expect(afterSync.rows[0]?.created_at.getTime()).toBe(
      beforeSync.rows[0]?.created_at.getTime(),
    );

    // Published grading model versions can only be archived; archived versions are immutable.
    const versionRow = await pool.query<{ id: string }>(
      // The one the seed assigns to the active IES: records may only use that one.
      `SELECT version_id AS id FROM ies_grading_models LIMIT 1`,
    );
    const versionId = versionRow.rows[0]?.id;
    expect(versionId).toBeDefined();

    await expectQueryError(
      pool,
      `UPDATE grading_model_versions SET decimals = 2 WHERE id = $1`,
      [versionId],
    );
    await expectQueryError(
      pool,
      `DELETE FROM grading_model_versions WHERE id = $1`,
      [versionId],
    );

    await pool.query(
      `UPDATE grading_model_versions SET status = 'ARCHIVED', updated_at = now() WHERE id = $1`,
      [versionId],
    );
    await expectQueryError(
      pool,
      `UPDATE grading_model_versions SET status = 'DRAFT' WHERE id = $1`,
      [versionId],
    );
    await expectQueryError(
      pool,
      `DELETE FROM grading_model_versions WHERE id = $1`,
      [versionId],
    );

    // Tenant schema check constraints reject inconsistent tracking and cutoff records.
    const activePeriod = await pool.query<{ id: string }>(
      `SELECT id FROM academic_periods WHERE code = '2026-2'`,
    );
    const activeProgram = await pool.query<{ id: string }>(
      `SELECT p.id FROM programs p JOIN ies i ON i.id = p.ies_id
       WHERE i.schema_name = 'ies_demo_active' LIMIT 1`,
    );
    const periodId = activePeriod.rows[0]?.id;
    const programId = activeProgram.rows[0]?.id;
    expect(periodId).toBeDefined();
    expect(programId).toBeDefined();

    await expectQueryError(
      pool,
      `INSERT INTO ies_demo_active.tracking_records
         (id, beneficiary_id, period_id, program_id, semester, version_id, status, updated_at)
       VALUES ($1, $2, $3, $4, 1, $5, 'CLOSED', now())`,
      [randomUUID(), targetBeneficiaryId, periodId, programId, versionId],
    );

    const trackingRecordId = randomUUID();
    await pool.query(
      `INSERT INTO ies_demo_active.tracking_records
         (id, beneficiary_id, period_id, program_id, semester, version_id, status, updated_at)
       VALUES ($1, $2, $3, $4, 1, $5, 'OPEN', now())`,
      [trackingRecordId, targetBeneficiaryId, periodId, programId, versionId],
    );
    const component = await pool.query<{ id: string }>(
      `SELECT id FROM grading_model_components WHERE version_id = $1 LIMIT 1`,
      [versionId],
    );
    await expectQueryError(
      pool,
      `INSERT INTO ies_demo_active.cutoff_grades
         (id, tracking_record_id, component_id, not_graded, not_graded_reason, grade, updated_at)
       VALUES ($1, $2, $3, true, 'Sick leave', 4.0, now())`,
      [randomUUID(), trackingRecordId, component.rows[0]?.id],
    );
    await expectQueryError(
      pool,
      `INSERT INTO ies_demo_active.subject_records
         (id, tracking_record_id, name, grade, updated_at)
       VALUES ($1, $2, 'Calculus', -1, now())`,
      [randomUUID(), trackingRecordId],
    );
  } finally {
    await pool.end();
  }
});
