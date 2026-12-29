// Alerts of missing records, their notices and their follow-up actions,
// against a real Postgres with two IES schemas.
import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import {
  NotFoundException,
  type INestApplicationContext,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { memoryAdapter } from 'better-auth/adapters/memory';
import pg from 'pg';
import {
  GenericContainer,
  Wait,
  type StartedTestContainer,
} from 'testcontainers';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CommonModule } from '../../../src/common/common.module.js';
import { FollowUpStatus } from '../../../src/common/enums/index.js';
import { PrismaModule } from '../../../src/database/prisma.module.js';
import { AlertActionsModule } from '../../../src/modules/alert-actions/alert-actions.module.js';
import { AlertActionsService } from '../../../src/modules/alert-actions/alert-actions.service.js';
import { AuditModule } from '../../../src/modules/audit/audit.module.js';
import type { AuthConfig } from '../../../src/modules/auth/config/auth.config.js';
import { createBetterAuth } from '../../../src/modules/auth/config/better-auth.config.js';
import { PasswordResetHooks } from '../../../src/modules/auth/config/password-reset-hooks.js';
import { AuthModule } from '../../../src/modules/auth/index.js';
import { MailModule } from '../../../src/modules/mail/mail.module.js';
import { MailService } from '../../../src/modules/mail/mail.service.js';
import { AlertSweepModule } from '../../../src/modules/notifications/alert-sweep.module.js';
import { AlertSweep } from '../../../src/modules/notifications/alert-sweep.service.js';
import { adminUser, operatorOf } from '../../helpers/users.js';

const ROOT = resolve(import.meta.dirname, '../../..');
const PRISMA_CLI = createRequire(import.meta.url).resolve(
  'prisma/build/index.js',
);
const SCHEMA_A = 'ies_alerts_a';
const SCHEMA_B = 'ies_alerts_b';

describe('Alerts of missing records (integration)', () => {
  let container: StartedTestContainer;
  let db: pg.Pool;
  let app: INestApplicationContext;
  let sweep: AlertSweep;
  let actions: AlertActionsService;

  const admin = { ...adminUser, id: randomUUID() };
  const operator = { ...operatorOf('ies-a'), id: randomUUID() };
  const outsider = { ...operatorOf('ies-b'), id: randomUUID() };
  const studentId = randomUUID();

  const alerts = async (type: string) => {
    const { rows } = await db.query<{
      id: string;
      status: string;
      closing_reason: string | null;
      notified_at: Date | null;
    }>(`SELECT * FROM ${SCHEMA_A}.alerts WHERE alert_type = $1`, [type]);
    return rows;
  };

  beforeAll(async () => {
    const password = randomBytes(16).toString('hex');
    container = await new GenericContainer('postgres:16-alpine')
      .withEnvironment({ POSTGRES_PASSWORD: password })
      .withExposedPorts(5432)
      .withWaitStrategy(
        Wait.forLogMessage('database system is ready to accept connections', 2),
      )
      .start();
    const databaseUrl = `postgres://postgres:${password}@${container.getHost()}:${container.getMappedPort(5432)}/postgres`;
    db = new pg.Pool({ connectionString: databaseUrl });
    const run = (args: string[]) =>
      execFileSync(process.execPath, args, {
        cwd: ROOT,
        stdio: 'pipe',
        env: { ...process.env, NODE_ENV: 'test', DATABASE_URL: databaseUrl },
      });

    run([PRISMA_CLI, 'migrate', 'deploy']);
    await db.query(
      `INSERT INTO public.ies (id, name, tax_id, schema_name, status, updated_at)
       VALUES ('ies-a', 'IES A', '900000001-1', $1, 'ACTIVE', now()),
              ('ies-b', 'IES B', '900000002-2', $2, 'ACTIVE', now())`,
      [SCHEMA_A, SCHEMA_B],
    );
    run(['scripts/migrate-tenants.ts']);
    await db.query(
      `INSERT INTO public.programs (id, ies_id, name, duration_semesters, schedule, updated_at)
       VALUES ('program', 'ies-a', 'Systems', 4, 'DAY', now())`,
    );
    await db.query(
      `INSERT INTO ${SCHEMA_A}.beneficiaries
         (id, full_name, document_number, email, phone, origin_school, program_id,
          current_semester, admission_date, cohort_year, status, updated_at)
       VALUES ($1, 'Ana Student', 'ALR-1', 'ana@example.com', '3001112233',
         'School', 'program', 1, '2027-01-01', 2027, 'ACTIVE', now())`,
      [studentId],
    );
    await db.query(
      `INSERT INTO public."user"
         (id, name, email, "emailVerified", role, "iesId", "studentId", status, "createdAt", "updatedAt")
       VALUES
         ($1, 'Admin', 'admin@example.com', true, 'ADMIN', null, null, 'ACTIVE', now(), now()),
         ($2, 'Operator', 'op@example.com', true, 'IES_OPERATOR', 'ies-a', null, 'ACTIVE', now(), now()),
         ($3, 'Other', 'other@example.com', true, 'IES_OPERATOR', 'ies-b', null, 'ACTIVE', now(), now()),
         ($4, 'Ana', 'ana@example.com', true, 'STUDENT', 'ies-a', $5, 'ACTIVE', now(), now())`,
      [admin.id, operator.id, outsider.id, randomUUID(), studentId],
    );
    await db.query(
      `INSERT INTO public.academic_periods
         (id, code, start_date, end_date, grade_deadline, grade_cutoff_windows,
          self_report_windows, status, updated_at)
       VALUES ('period', 'ALR-2027-1', '2027-01-15', '2027-06-10', '2027-06-15',
         '[]', $1, 'OPEN', now())`,
      [
        JSON.stringify([
          {
            name: 'March',
            startDate: '2027-03-01T05:00:00.000Z',
            endDate: '2027-04-01T04:59:59.999Z',
          },
        ]),
      ],
    );
    // The sheet is a fixture: skip the publication rules of its grading model.
    const fixture = await db.connect();
    await fixture.query('SET session_replication_role = replica');
    await fixture.query(
      `INSERT INTO public.grading_models (id, code, name, model_type, updated_at)
       VALUES ('model', 'ALR', 'Alerts', 'CUTOFFS', now())`,
    );
    await fixture.query(
      `INSERT INTO public.grading_model_versions
         (id, grading_model_id, version, scale_min, scale_max, passing_grade, periodicity, updated_at)
       VALUES ('version', 'model', 1, 0, 5, 3, 'SEMIANNUAL', now())`,
    );
    await fixture.query(
      `INSERT INTO public.grading_model_components (id, version_id, position, name, weight_pct, updated_at)
       VALUES ('component', 'version', 1, 'First', 100, now())`,
    );
    await fixture.query(
      `INSERT INTO ${SCHEMA_A}.tracking_records
         (id, beneficiary_id, period_id, program_id, semester, version_id, updated_at)
       VALUES ('sheet', $1, 'period', 'program', 1, 'version', now())`,
      [studentId],
    );

    await fixture.query('RESET session_replication_role');
    fixture.release();

    const authConfig: AuthConfig = {
      baseURL: 'http://localhost:3004',
      secret: randomBytes(32).toString('hex'),
      databaseUrl,
      trustedOrigins: ['http://localhost:3004'],
      jwtIssuer: 'http://localhost:3004',
      jwtAudience: 'http://localhost:3004',
    };
    const hooks = new PasswordResetHooks();
    const auth = createBetterAuth(
      authConfig,
      memoryAdapter({
        user: [],
        session: [],
        account: [],
        verification: [],
        jwks: [],
        rateLimit: [],
      }),
      hooks,
    );
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          skipProcessEnv: true,
          load: [() => ({ NODE_ENV: 'test', DATABASE_URL: databaseUrl })],
        }),
        PrismaModule,
        CommonModule,
        MailModule,
        AuditModule,
        AuthModule.forRoot({
          config: authConfig,
          auth,
          passwordResetHooks: hooks,
        }),
        AlertSweepModule,
        AlertActionsModule,
      ],
    }).compile();
    app = await moduleRef.init();
    sweep = app.get(AlertSweep);
    actions = app.get(AlertActionsService);
  }, 300_000);

  async function runSweep(now?: Date) {
    await sweep.detect(now);
    await sweep.announce();
  }

  afterAll(async () => {
    await app?.close();
    await db?.end();
    await container?.stop();
  });

  it('reminds the student once when the window opens and once before it closes', async () => {
    const send = vi.spyOn(app.get(MailService), 'sendSelfReportReminderEmail');

    await runSweep(new Date('2027-03-10T12:00:00Z'));
    await runSweep(new Date('2027-03-11T12:00:00Z'));
    expect(send).toHaveBeenCalledTimes(1);

    await runSweep(new Date('2027-03-30T12:00:00Z'));
    await runSweep(new Date('2027-03-31T12:00:00Z'));
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('opens one alert per cause across sweeps and marks it notified without SMTP', async () => {
    const now = new Date('2027-07-01T12:00:00Z');

    await runSweep(now);
    await runSweep(now);

    for (const type of ['CUTOFF_MISSING', 'SELF_REPORT_MISSING']) {
      const rows = await alerts(type);
      expect(rows).toHaveLength(1);
      expect(rows[0]?.status).toBe('OPEN');
      expect(rows[0]?.notified_at).toBeInstanceOf(Date);
    }
    const { rows } = await db.query(`SELECT * FROM ${SCHEMA_A}.alert_history`);
    expect(rows).toHaveLength(2);
  });

  it('records follow-up actions and hides them from another IES', async () => {
    const [alert] = await alerts('CUTOFF_MISSING');
    const alertId = alert?.id ?? '';

    const created = await actions.create(
      alertId,
      { description: 'Call the student', dueDate: '2020-01-01' },
      operator,
    );
    const board = await actions.board(
      { page: 1, limit: 10, status: FollowUpStatus.OPEN, overdue: 'true' },
      operator,
    );
    expect(board.data.map((a) => a.id)).toEqual([created.id]);
    const done = await actions.update(
      { alertId, actionId: created.id },
      { status: FollowUpStatus.CLOSED },
      operator,
    );
    expect(done.completedAt).toBeInstanceOf(Date);

    await expect(
      actions.findByAlert(alertId, { page: 1, limit: 10 }, outsider),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      actions.create(alertId, { description: 'x' }, outsider),
    ).rejects.toBeInstanceOf(NotFoundException);
    const foreign = await actions.board(
      { page: 1, limit: 10, status: FollowUpStatus.CLOSED, overdue: 'false' },
      outsider,
    );
    expect(foreign.data).toEqual([]);
    const audit = await db.query(
      `SELECT 1 FROM public.audit_logs WHERE entity = 'alert_actions'`,
    );
    expect(audit.rows).toHaveLength(2);
  });

  it('closes the alert once the cutoff is registered and does not reopen a dismissed one', async () => {
    await db.query(
      `INSERT INTO ${SCHEMA_A}.cutoff_grades
         (id, tracking_record_id, component_id, grade, graded_on, status, submitted_at, updated_at)
       VALUES ('grade', 'sheet', 'component', 4, '2027-06-20', 'SUBMITTED', now(), now())`,
    );
    await db.query(
      `UPDATE ${SCHEMA_A}.alerts SET status = 'CLOSED', closed_at = '2027-07-01T13:00:00Z',
         closing_reason = 'Contacted.' WHERE alert_type = 'SELF_REPORT_MISSING'`,
    );

    await runSweep(new Date('2027-07-02T12:00:00Z'));

    expect((await alerts('CUTOFF_MISSING'))[0]).toMatchObject({
      status: 'CLOSED',
      closing_reason: 'Resolved by the student record.',
    });
    expect(await alerts('SELF_REPORT_MISSING')).toHaveLength(1);
  });

  it('asks only ACTIVE students for self-reports and closes the alert of one who stops being active', async () => {
    const setStatus = (status: string) =>
      db.query(
        `UPDATE ${SCHEMA_A}.beneficiaries SET status = $1, status_cause = $2`,
        [status, status === 'SUSPENDED' ? 'SUSPENSION' : null],
      );
    const open = async (type: string) =>
      (await alerts(type)).filter((alert) => alert.status === 'OPEN');
    const now = new Date('2027-07-03T12:00:00Z');
    // Forget the dismissal and the cutoff so both causes apply again.
    await db.query(`DELETE FROM ${SCHEMA_A}.alert_history`);
    await db.query(`DELETE FROM ${SCHEMA_A}.alert_actions`);
    await db.query(`DELETE FROM ${SCHEMA_A}.alerts`);
    // A submitted grade is locked by a trigger: skip it to remove the fixture.
    const fixture = await db.connect();
    await fixture.query('SET session_replication_role = replica');
    await fixture.query(`DELETE FROM ${SCHEMA_A}.cutoff_grades`);
    await fixture.query('RESET session_replication_role');
    fixture.release();
    await runSweep(now);
    expect(await open('SELF_REPORT_MISSING')).toHaveLength(1);

    await setStatus('SUSPENDED');
    await runSweep(now);
    await runSweep(now);

    expect(await open('SELF_REPORT_MISSING')).toEqual([]);
    expect((await alerts('SELF_REPORT_MISSING'))[0]?.closing_reason).toBe(
      'Resolved by the student record.',
    );
    expect(await open('CUTOFF_MISSING')).toHaveLength(1);
  });
});
