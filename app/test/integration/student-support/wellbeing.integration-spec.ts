import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import {
  ConflictException,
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
import {
  WellbeingDimension,
  WellbeingLevel,
  WellbeingScale,
} from '../../../src/common/enums/index.js';
import { AuditLogger } from '../../../src/common/ports/audit-logger.js';
import { EventPublisher } from '../../../src/common/ports/event-publisher.js';
import { PrismaModule } from '../../../src/database/prisma.module.js';
import { TenantPrismaService } from '../../../src/database/tenant-prisma.service.js';
import { AcademicPeriodsModule } from '../../../src/modules/academic-periods/academic-periods.module.js';
import { AcademicPeriodDao } from '../../../src/modules/academic-periods/dao/academic-period.dao.js';
import { AcademicPeriodsService } from '../../../src/modules/academic-periods/services/academic-periods.service.js';
import { PeriodIesService } from '../../../src/modules/academic-periods/services/period-ies.service.js';
import { PeriodLifecycleService } from '../../../src/modules/academic-periods/services/period-lifecycle.service.js';
import { AcademicTrackingModule } from '../../../src/modules/academic-tracking/academic-tracking.module.js';
import { TrackingEventsListener } from '../../../src/modules/academic-tracking/listeners/tracking-events.listener.js';
import { TrackingConsolidatedService } from '../../../src/modules/academic-tracking/services/tracking-consolidated.service.js';
import { AuditModule } from '../../../src/modules/audit/audit.module.js';
import type { AuthConfig } from '../../../src/modules/auth/config/auth.config.js';
import { createBetterAuth } from '../../../src/modules/auth/config/better-auth.config.js';
import { PasswordResetHooks } from '../../../src/modules/auth/config/password-reset-hooks.js';
import { AuthModule } from '../../../src/modules/auth/index.js';
import { GradingModelsModule } from '../../../src/modules/grading-models/grading-models.module.js';
import { GRADING_MODEL_TEMPLATES } from '../../../src/modules/grading-models/rules/grading-model-templates.js';
import { GradingModelAssignmentsService } from '../../../src/modules/grading-models/services/grading-model-assignments.service.js';
import { GradingModelPublicationService } from '../../../src/modules/grading-models/services/grading-model-publication.service.js';
import { GradingModelsService } from '../../../src/modules/grading-models/services/grading-models.service.js';
import { IesModule } from '../../../src/modules/ies/ies.module.js';
import { ProgramsModule } from '../../../src/modules/programs/programs.module.js';
import { WellbeingModule } from '../../../src/modules/wellbeing/wellbeing.module.js';
import { WellbeingService } from '../../../src/modules/wellbeing/wellbeing.service.js';
import { WELLBEING_INDICATOR_CHANGED_EVENT } from '../../../src/modules/wellbeing/wellbeing.types.js';
import { adminUser, operatorOf } from '../../helpers/users.js';
import {
  BEFORE_2027_PERIODS,
  startClockAt,
  stopClock,
} from '../../helpers/program-clock.js';

const ROOT = resolve(import.meta.dirname, '../../..');
const PRISMA_CLI = createRequire(import.meta.url).resolve(
  'prisma/build/index.js',
);
const SETUP_TIMEOUT = 300_000;
const IES_ID = 'ies-wellbeing-int';
const IES_SCHEMA = 'ies_wellbeing_int';
const PROGRAM_ID = 'prog-wellbeing-int';
const BENEFICIARY_ID = 'ben-wellbeing-int';
const SENSITIVE_NOTE = 'Talks about a family illness';

const level = (
  dimension: WellbeingDimension,
  indicator:
    'PHYSICAL_HEALTH' | 'EMOTIONAL_SOCIAL' | 'GOALS_MOTIVATION' | 'ACTION_PLAN',
  value: WellbeingLevel,
) => ({ dimension, indicator, scale: WellbeingScale.LEVEL, value });

describe('Wellbeing indicators on Postgres (integration)', () => {
  let container: StartedTestContainer;
  let databaseUrl: string;
  let db: pg.Pool;
  let app: INestApplicationContext;
  let wellbeing: WellbeingService;
  let recordId: string;
  let periodId: string;

  const admin = { ...adminUser, id: randomUUID() };
  const operator = { ...operatorOf(IES_ID), id: randomUUID() };

  function run(args: string[]): void {
    execFileSync(process.execPath, args, {
      cwd: ROOT,
      stdio: 'pipe',
      env: { ...process.env, NODE_ENV: 'test', DATABASE_URL: databaseUrl },
    });
  }

  /**
   * Holds the tracking record row with FOR UPDATE, starts the attempts, waits
   * until `waiters` of them are blocked on it, runs `beforeRelease` in the
   * holding transaction and commits. Returns each result or its error. The
   * holder always ends, so a failing step cannot leave the attempts waiting.
   */
  async function raceWithRecordLock<T>(
    start: () => Array<Promise<T>>,
    waiters: number,
    beforeRelease?: (holder: pg.PoolClient) => Promise<void>,
  ): Promise<Array<T | Error>> {
    const holder = await db.connect();
    await holder.query('BEGIN');
    await holder.query(
      `SELECT 1 FROM ${IES_SCHEMA}.tracking_records WHERE id = $1 FOR UPDATE`,
      [recordId],
    );
    const settled = start().map((attempt) =>
      attempt.then(
        (value) => value,
        (error: unknown) =>
          error instanceof Error ? error : new Error(String(error)),
      ),
    );
    try {
      await waitForLockWaiters(waiters);
      await beforeRelease?.(holder);
      await holder.query('COMMIT');
    } catch (error) {
      await holder.query('ROLLBACK');
      throw error;
    } finally {
      holder.release();
    }
    return Promise.all(settled);
  }

  /**
   * Moves the record to a status as the closure workflow would. The triggers
   * are skipped in this transaction only: the record has no grades, and
   * closing it for real would need the whole HU-08 grading flow.
   */
  async function setRecordStatus(
    client: pg.PoolClient,
    status: string,
  ): Promise<void> {
    await client.query('SET LOCAL session_replication_role = replica');
    await client.query(
      `UPDATE ${IES_SCHEMA}.tracking_records
       SET status = $2::"${IES_SCHEMA}"."TrackingRecordStatus" WHERE id = $1`,
      [recordId, status],
    );
  }

  async function reopenRecord(): Promise<void> {
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      await setRecordStatus(client, 'OPEN');
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Creates and opens a period of the IES; opening it generates the tracking
   * record of the beneficiary (HU-08). Dates are calendar days in Bogota.
   */
  async function openPeriodWithRecord(
    code: string,
    start: string,
    end: string,
    beforeOpen?: (periodId: string) => Promise<void>,
  ): Promise<{ periodId: string; recordId: string }> {
    const endDate = new Date(`${end}T23:59:59-05:00`);
    const period = await app.get(AcademicPeriodsService).create(
      {
        code,
        startDate: new Date(`${start}T00:00:00-05:00`),
        endDate,
        gradeDeadline: new Date(endDate.getTime() + 14 * 86_400_000),
        gradeCutoffWindows: [],
        selfReportWindows: [],
      },
      admin,
    );
    await beforeOpen?.(period.id);
    await app.get(PeriodLifecycleService).open(period.id, admin);
    await app.get(TrackingEventsListener).waitForPending();
    const page = await app
      .get(TrackingConsolidatedService)
      .findAll({ periodId: period.id, page: 1, limit: 20 }, operator);
    const record = page.data[0]?.record;
    if (!record)
      throw new Error(`No tracking record was generated for ${code}`);
    return { periodId: period.id, recordId: record.id };
  }

  /**
   * Makes the next wellbeing write stop inside its transaction, right when it
   * writes its audit entry: its locks are held and nothing is committed yet.
   */
  function pauseNextWrite(): { reached: Promise<void>; release: () => void } {
    const audit = app.get(AuditLogger);
    const record = audit.record.bind(audit);
    let arrive = (): void => undefined;
    let release = (): void => undefined;
    const reached = new Promise<void>((resolve) => {
      arrive = resolve;
    });
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    vi.spyOn(audit, 'record').mockImplementationOnce(async (entry, tx) => {
      arrive();
      await gate;
      return record(entry, tx);
    });
    return { reached, release };
  }

  /** Waits until `count` sessions are blocked on a row lock. */
  async function waitForLockWaiters(count: number): Promise<void> {
    await vi.waitFor(
      async () => {
        const { rows } = await db.query<{ waiting: number }>(
          `SELECT count(*)::int AS waiting FROM pg_stat_activity
           WHERE wait_event_type = 'Lock'`,
        );
        expect(rows[0]?.waiting).toBeGreaterThanOrEqual(count);
      },
      { timeout: 15_000, interval: 50 },
    );
  }

  async function auditRows(entityId: string) {
    const { rows } = await db.query<{
      action: string;
      old_value: Record<string, unknown> | null;
      new_value: Record<string, unknown>;
      reason: string | null;
      student_id: string | null;
    }>(
      `SELECT action, old_value, new_value, reason, student_id
       FROM public.audit_logs WHERE entity = 'WellbeingIndicator' AND entity_id = $1
       ORDER BY created_at, id`,
      [entityId],
    );
    return rows;
  }

  async function indicatorId(indicator: string): Promise<string> {
    const { rows } = await db.query<{ id: string }>(
      `SELECT id FROM ${IES_SCHEMA}.wellbeing_indicators
       WHERE tracking_record_id = $1 AND indicator = $2`,
      [recordId, indicator],
    );
    const id = rows[0]?.id;
    if (!id) throw new Error(`Indicator ${indicator} is not registered`);
    return id;
  }

  async function countIndicatorsIn(trackingRecordId: string): Promise<number> {
    const { rows } = await db.query<{ total: number }>(
      `SELECT count(*)::int AS total FROM ${IES_SCHEMA}.wellbeing_indicators
       WHERE tracking_record_id = $1`,
      [trackingRecordId],
    );
    return rows[0]?.total ?? 0;
  }

  async function countIndicators(indicator: string): Promise<number> {
    const { rows } = await db.query<{ total: number }>(
      `SELECT count(*)::int AS total FROM ${IES_SCHEMA}.wellbeing_indicators
       WHERE tracking_record_id = $1 AND indicator = $2`,
      [recordId, indicator],
    );
    return rows[0]?.total ?? 0;
  }

  beforeAll(async () => {
    startClockAt(BEFORE_2027_PERIODS);
    const password = randomBytes(16).toString('hex');
    container = await new GenericContainer('postgres:16-alpine')
      .withEnvironment({ POSTGRES_PASSWORD: password })
      .withExposedPorts(5432)
      .withWaitStrategy(
        Wait.forLogMessage('database system is ready to accept connections', 2),
      )
      .start();
    databaseUrl = `postgres://postgres:${password}@${container.getHost()}:${container.getMappedPort(5432)}/postgres`;
    db = new pg.Pool({ connectionString: databaseUrl, max: 8 });
    run([PRISMA_CLI, 'migrate', 'deploy']);

    await db.query(
      `INSERT INTO public.ies (id, name, tax_id, schema_name, status, updated_at)
       VALUES ($1, 'Wellbeing IES', '999000222-1', $2, 'DRAFT', now())`,
      [IES_ID, IES_SCHEMA],
    );
    await db.query(
      `INSERT INTO public.programs (id, ies_id, name, duration_semesters, schedule, updated_at)
       VALUES ($1, $2, 'Psychology', 10, 'DAY', now())`,
      [PROGRAM_ID, IES_ID],
    );
    await db.query(
      `INSERT INTO public."user"
         (id, name, email, "emailVerified", role, "iesId", status, "createdAt", "updatedAt")
       VALUES
         ($1, 'Wb Admin', 'wb-admin@example.com', true, 'ADMIN', null, 'ACTIVE', now(), now()),
         ($2, 'Wb Operator', 'wb-op@example.com', true, 'IES_OPERATOR', $3, 'ACTIVE', now(), now())`,
      [admin.id, operator.id, IES_ID],
    );
    run(['scripts/migrate-tenants.ts']);
    await db.query(
      `INSERT INTO ${IES_SCHEMA}.beneficiaries
         (id, full_name, document_number, email, phone, origin_school, program_id, current_semester, admission_date, cohort_year, status, updated_at)
       VALUES ($1, 'Synthetic Student', 'WB-INT-1', 'wb-student@example.com', '3001112255', 'School W', $2, 2, '2026-02-01', 2026, 'ACTIVE', now())`,
      [BENEFICIARY_ID, PROGRAM_ID],
    );

    const authConfig: AuthConfig = {
      baseURL: 'http://localhost:3003',
      secret: randomBytes(32).toString('hex'),
      databaseUrl,
      trustedOrigins: ['http://localhost:3003'],
      jwtIssuer: 'http://localhost:3003',
      jwtAudience: 'http://localhost:3003',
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
          load: [() => ({ DATABASE_URL: databaseUrl })],
        }),
        PrismaModule,
        CommonModule,
        AuditModule,
        AuthModule.forRoot({
          config: authConfig,
          auth,
          passwordResetHooks: hooks,
        }),
        IesModule,
        ProgramsModule,
        AcademicPeriodsModule,
        GradingModelsModule,
        AcademicTrackingModule,
        WellbeingModule,
      ],
    }).compile();
    app = await moduleRef.init();
    wellbeing = app.get(WellbeingService);

    // A tracking record needs a published grading model (HU-08): build one.
    const opened = await openPeriodWithRecord(
      'WB-INT-2027-1',
      '2027-01-15',
      '2027-06-30',
      async (firstPeriodId) => {
        const template = GRADING_MODEL_TEMPLATES.find(
          (item) => item.key === 'M1',
        );
        if (!template) throw new Error('M1 template missing');
        const model = await app
          .get(GradingModelsService)
          .create(
            { ...structuredClone(template.body), code: 'WB_INT_M1' },
            admin,
          );
        const published = await app
          .get(GradingModelPublicationService)
          .publish(model.version.id, admin);
        // Later periods start after this one and inherit the assignment.
        await app.get(GradingModelAssignmentsService).assign(
          IES_ID,
          {
            versionId: published.version.id,
            fromPeriodId: firstPeriodId,
            programId: null,
            reason: 'Wellbeing integration test',
          },
          admin,
        );
      },
    );
    periodId = opened.periodId;
    recordId = opened.recordId;
  }, SETUP_TIMEOUT);

  afterAll(async () => {
    stopClock();
    await app?.close();
    await db?.end();
    await container?.stop();
  });

  describe('database rules', () => {
    const insert = (columns: Record<string, string | null>) =>
      db.query(
        `INSERT INTO ${IES_SCHEMA}.wellbeing_indicators
           (id, tracking_record_id, dimension, indicator, value, scale, notes, updated_at)
         VALUES (gen_random_uuid()::text, $1, $2::"${IES_SCHEMA}"."WellbeingDimension", $3, $4,
                 $5::"${IES_SCHEMA}"."WellbeingScale", $6, now())`,
        [
          recordId,
          columns.dimension ?? 'WELLBEING',
          columns.indicator ?? 'PHYSICAL_HEALTH',
          columns.value ?? 'LOW',
          columns.scale === undefined ? 'LEVEL' : columns.scale,
          columns.notes ?? null,
        ],
      );

    it.each([
      ['a number on the LEVEL scale', { value: '4' }],
      ['a level on the NUMERIC scale', { scale: 'NUMERIC', value: 'LOW' }],
      ['a number out of range', { scale: 'NUMERIC', value: '6' }],
      ['a decimal', { scale: 'NUMERIC', value: '2.5' }],
      ['an indicator out of the catalog', { indicator: 'SLEEP' }],
      [
        'an indicator in the wrong dimension',
        { dimension: 'LIFE_PROJECT', indicator: 'PHYSICAL_HEALTH' },
      ],
      ['empty notes', { notes: '' }],
      ['notes over 1000 characters', { notes: 'a'.repeat(1001) }],
    ])('rejects %s with a CHECK (23514)', async (_case, columns) => {
      await expect(insert(columns)).rejects.toMatchObject({ code: '23514' });
    });

    it('keeps accepting rows without a scale, as they were before HU-12', async () => {
      await insert({
        dimension: 'WELLBEING',
        indicator: 'motivation',
        value: 'HIGH',
        scale: null,
      });
      expect(await countIndicators('motivation')).toBe(1);
    });
  });

  describe('service on Postgres', () => {
    it('stores the indicator, audits it and queues a fresh risk calculation', async () => {
      const revision = async () => {
        const { rows } = await db.query<{ revision: string }>(
          'SELECT revision FROM public.risk_jobs WHERE ies_id=$1 AND beneficiary_id=$2 AND period_id=$3',
          [IES_ID, BENEFICIARY_ID, periodId],
        );
        return rows[0]?.revision;
      };
      const before = await revision();
      const saved = await wellbeing.register(
        recordId,
        {
          ...level(
            WellbeingDimension.WELLBEING,
            'PHYSICAL_HEALTH',
            WellbeingLevel.MEDIUM,
          ),
          notes: SENSITIVE_NOTE,
        },
        operator,
      );
      const { rows } = await db.query(
        `SELECT scale, value, notes, registered_by_id, updated_by_id
         FROM ${IES_SCHEMA}.wellbeing_indicators WHERE id = $1`,
        [saved.id],
      );
      expect(rows[0]).toEqual({
        scale: 'LEVEL',
        value: 'MEDIUM',
        notes: SENSITIVE_NOTE,
        registered_by_id: operator.id,
        updated_by_id: operator.id,
      });
      const after = await revision();
      expect(after).toBeDefined();
      expect(after).not.toBe(before);
      const audit = await auditRows(saved.id);
      expect(audit).toHaveLength(1);
      expect(audit[0]).toMatchObject({
        action: 'CREATE',
        student_id: BENEFICIARY_ID,
        new_value: { value: 'MEDIUM', hasNotes: true },
      });
      expect(JSON.stringify(audit)).not.toContain(SENSITIVE_NOTE);
    });

    it('rolls the value back when its audit row cannot be written', async () => {
      const spy = vi
        .spyOn(app.get(AuditLogger), 'record')
        .mockRejectedValueOnce(new Error('audit unavailable'));
      try {
        await expect(
          wellbeing.register(
            recordId,
            level(
              WellbeingDimension.WELLBEING,
              'EMOTIONAL_SOCIAL',
              WellbeingLevel.HIGH,
            ),
            operator,
          ),
        ).rejects.toThrow('audit unavailable');
      } finally {
        spy.mockRestore();
      }
      expect(await countIndicators('EMOTIONAL_SOCIAL')).toBe(0);
    });

    it('keeps the committed value when the event cannot be published', async () => {
      const spy = vi
        .spyOn(app.get(EventPublisher), 'publish')
        .mockRejectedValueOnce(new Error('bus unavailable'));
      try {
        await wellbeing.register(
          recordId,
          level(
            WellbeingDimension.WELLBEING,
            'EMOTIONAL_SOCIAL',
            WellbeingLevel.HIGH,
          ),
          operator,
        );
        expect(spy).toHaveBeenCalledWith(
          WELLBEING_INDICATOR_CHANGED_EVENT,
          expect.not.objectContaining({ notes: expect.anything() }),
        );
      } finally {
        spy.mockRestore();
      }
      expect(await countIndicators('EMOTIONAL_SOCIAL')).toBe(1);
    });

    it('reads rows without a scale but refuses to correct them (409)', async () => {
      const legacyId = await indicatorId('motivation');
      await expect(
        wellbeing.findOne(recordId, legacyId, operator),
      ).resolves.toMatchObject({ scale: null, value: 'HIGH' });
      await expect(
        wellbeing.correct(recordId, legacyId, { notes: null }, operator),
      ).rejects.toThrow(ConflictException);
    });

    it('filters and pages the history of the beneficiary in a stable order', async () => {
      const all = await wellbeing.listHistory(
        BENEFICIARY_ID,
        { page: 1, limit: 100 },
        operator,
      );
      const wellbeingOnly = await wellbeing.listHistory(
        BENEFICIARY_ID,
        {
          page: 1,
          limit: 1,
          periodId,
          dimension: WellbeingDimension.WELLBEING,
          indicator: 'PHYSICAL_HEALTH',
        },
        operator,
      );
      expect(all.meta.total).toBe(3);
      expect(wellbeingOnly.meta).toMatchObject({ total: 1, hasNext: false });
      expect(wellbeingOnly.data[0]?.indicator).toBe('PHYSICAL_HEALTH');

      const future = await wellbeing.listHistory(
        BENEFICIARY_ID,
        { page: 1, limit: 100, from: new Date('2099-01-01T05:00:00Z') },
        operator,
      );
      expect(future.meta.total).toBe(0);

      const again = await wellbeing.listHistory(
        BENEFICIARY_ID,
        { page: 1, limit: 100 },
        operator,
      );
      expect(again.data.map((item) => item.id)).toEqual(
        all.data.map((item) => item.id),
      );
    });
  });

  describe('closing the period while a wellbeing value is written', () => {
    const physicalHealth = level(
      WellbeingDimension.WELLBEING,
      'PHYSICAL_HEALTH',
      WellbeingLevel.MEDIUM,
    );
    const settle = <T>(attempt: Promise<T>): Promise<T | Error> =>
      attempt.then(
        (value) => value,
        (error: unknown) =>
          error instanceof Error ? error : new Error(String(error)),
      );

    /** These cases are about the locks: the record stays open to be written. */
    const skipPendingTrackingCheck = () =>
      vi
        .spyOn(app.get(AcademicPeriodDao), 'countPendingTracking')
        .mockResolvedValueOnce(0);

    /** Runs `close` while a registration on `target` is paused mid-transaction. */
    async function closeDuringWrite(
      target: string,
      close: () => Promise<unknown>,
    ): Promise<string[]> {
      skipPendingTrackingCheck();
      const finished: string[] = [];
      const pause = pauseNextWrite();
      const write = settle(
        wellbeing.register(target, physicalHealth, operator),
      ).then((result) => {
        finished.push('write');
        return result;
      });
      await pause.reached;
      const closing = settle(close()).then((result) => {
        finished.push('close');
        return result;
      });
      // The closure has to wait for the open write: it cannot commit first.
      await waitForLockWaiters(1);
      expect(finished).toEqual([]);
      pause.release();
      expect(await write).not.toBeInstanceOf(Error);
      expect(await closing).not.toBeInstanceOf(Error);
      return finished;
    }

    /** Starts a correction, waits until it is blocked by `holder`, commits. */
    async function writeDuringClosure(
      target: string,
      closeInHolder: (holder: pg.PoolClient) => Promise<void>,
    ): Promise<unknown> {
      const saved = await wellbeing.register(target, physicalHealth, operator);
      const holder = await db.connect();
      try {
        await holder.query('BEGIN');
        await closeInHolder(holder);
        const attempt = settle(
          wellbeing.correct(
            target,
            saved.id,
            { scale: WellbeingScale.NUMERIC, value: 5 },
            operator,
          ),
        );
        await waitForLockWaiters(1);
        await holder.query('COMMIT');
        const result = await attempt;
        const { rows } = await db.query(
          `SELECT value FROM ${IES_SCHEMA}.wellbeing_indicators WHERE id = $1`,
          [saved.id],
        );
        expect(rows[0]).toEqual({ value: 'MEDIUM' });
        return result;
      } catch (error) {
        await holder.query('ROLLBACK');
        throw error;
      } finally {
        holder.release();
      }
    }

    it('global closure: a closure that starts during a write waits for it', async () => {
      const target = await openPeriodWithRecord(
        'WB-INT-2027-2',
        '2027-07-15',
        '2027-12-15',
      );
      const order = await closeDuringWrite(target.recordId, () =>
        app
          .get(PeriodLifecycleService)
          .close(target.periodId, { reason: 'End of the term' }, admin),
      );
      expect(order).toEqual(['write', 'close']);
      await expect(
        wellbeing.register(
          target.recordId,
          level(
            WellbeingDimension.WELLBEING,
            'EMOTIONAL_SOCIAL',
            WellbeingLevel.LOW,
          ),
          operator,
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('global closure: a write that starts during a closure sees it and is refused', async () => {
      const target = await openPeriodWithRecord(
        'WB-INT-2028-1',
        '2028-01-15',
        '2028-06-30',
      );
      const result = await writeDuringClosure(
        target.recordId,
        async (holder) => {
          await holder.query(
            `UPDATE public.academic_periods SET status = 'CLOSED', updated_at = now() WHERE id = $1`,
            [target.periodId],
          );
        },
      );
      expect(result).toBeInstanceOf(ConflictException);
      expect((result as Error).message).toContain('period is closed');
    });

    it('IES closure: an approval that starts during a write waits for it', async () => {
      const target = await openPeriodWithRecord(
        'WB-INT-2028-2',
        '2028-07-15',
        '2028-12-15',
      );
      const periodIes = app.get(PeriodIesService);
      const key = { periodId: target.periodId, iesId: IES_ID };
      await periodIes.requestClosure(
        key,
        { reason: 'Term finished' },
        operator,
      );

      const order = await closeDuringWrite(target.recordId, () =>
        periodIes.approveClosure(key, { reason: 'Approved' }, admin),
      );
      expect(order).toEqual(['write', 'close']);
      await expect(
        wellbeing.register(
          target.recordId,
          level(
            WellbeingDimension.WELLBEING,
            'EMOTIONAL_SOCIAL',
            WellbeingLevel.LOW,
          ),
          operator,
        ),
      ).rejects.toThrow('closed for this IES');
    });

    it('IES closure: a write that starts during an approval sees it and is refused', async () => {
      const target = await openPeriodWithRecord(
        'WB-INT-2029-1',
        '2029-01-15',
        '2029-06-30',
      );
      const key = { periodId: target.periodId, iesId: IES_ID };
      await app
        .get(PeriodIesService)
        .requestClosure(key, { reason: 'Term finished' }, operator);
      const result = await writeDuringClosure(
        target.recordId,
        async (holder) => {
          await holder.query(
            `UPDATE public.period_ies_configs SET closed = true, closed_at = now()
           WHERE period_id = $1 AND ies_id = $2`,
            [target.periodId, IES_ID],
          );
        },
      );
      expect(result).toBeInstanceOf(ConflictException);
      expect((result as Error).message).toContain('closed for this IES');
    });

    it('IES closure without a configuration: request and approval during a write wait for it (D-9)', async () => {
      const target = await openPeriodWithRecord(
        'WB-INT-2030-1',
        '2030-01-15',
        '2030-06-30',
      );
      const periodIes = app.get(PeriodIesService);
      const key = { periodId: target.periodId, iesId: IES_ID };
      const configs = await db.query(
        'SELECT 1 FROM public.period_ies_configs WHERE period_id = $1',
        [target.periodId],
      );
      expect(configs.rowCount).toBe(0);

      // The write holds the period; the configuration is created and approved
      // while it is open. Only the lock on the period can make the approval wait.
      const order = await closeDuringWrite(target.recordId, async () => {
        await periodIes.requestClosure(
          key,
          { reason: 'Term finished' },
          operator,
        );
        await periodIes.approveClosure(key, { reason: 'Approved' }, admin);
      });
      expect(order).toEqual(['write', 'close']);
      expect(await countIndicatorsIn(target.recordId)).toBe(1);
      await expect(
        wellbeing.register(
          target.recordId,
          level(
            WellbeingDimension.WELLBEING,
            'EMOTIONAL_SOCIAL',
            WellbeingLevel.LOW,
          ),
          operator,
        ),
      ).rejects.toThrow('closed for this IES');
    });

    it('IES closure: a write that starts while the real approval holds the period waits and is refused', async () => {
      const target = await openPeriodWithRecord(
        'WB-INT-2030-2',
        '2030-07-15',
        '2030-12-15',
      );
      const periodIes = app.get(PeriodIesService);
      const key = { periodId: target.periodId, iesId: IES_ID };
      await periodIes.requestClosure(
        key,
        { reason: 'Term finished' },
        operator,
      );

      // The approval stops at its audit entry, holding the period row.
      skipPendingTrackingCheck();
      const pause = pauseNextWrite();
      const approval = settle(
        periodIes.approveClosure(key, { reason: 'Approved' }, admin),
      );
      await pause.reached;
      const write = settle(
        wellbeing.register(target.recordId, physicalHealth, operator),
      );
      await waitForLockWaiters(1);
      pause.release();
      expect(await approval).not.toBeInstanceOf(Error);
      const result = await write;
      expect(result).toBeInstanceOf(ConflictException);
      expect((result as Error).message).toContain('closed for this IES');
      expect(await countIndicatorsIn(target.recordId)).toBe(0);
    });
  });

  describe('pagination', () => {
    it('counts the total in the same snapshot as the page', async () => {
      const target = await openPeriodWithRecord(
        'WB-INT-2029-2',
        '2029-07-15',
        '2029-12-15',
      );
      await wellbeing.register(
        target.recordId,
        level(
          WellbeingDimension.LIFE_PROJECT,
          'ACTION_PLAN',
          WellbeingLevel.HIGH,
        ),
        operator,
      );
      // Another session commits a row between the page query and the count.
      const tenants = app.get(TenantPrismaService);
      const forIes = tenants.forIes.bind(tenants);
      const spy = vi
        .spyOn(tenants, 'forIes')
        .mockImplementation(async (iesId) => {
          const client = await forIes(iesId);
          return client.$extends({
            query: {
              wellbeingIndicator: {
                async findMany({ args, query }) {
                  const rows = await query(args);
                  await db.query(
                    `INSERT INTO ${IES_SCHEMA}.wellbeing_indicators
                     (id, tracking_record_id, dimension, indicator, value, updated_at)
                   VALUES (gen_random_uuid()::text, $1, 'WELLBEING', 'snapshot-probe', 'HIGH', now())`,
                    [target.recordId],
                  );
                  return rows;
                },
              },
            },
          }) as never;
        });

      const page = await wellbeing
        .listForRecord(target.recordId, { page: 1, limit: 100 }, operator)
        .finally(() => spy.mockRestore());
      expect(page.data).toHaveLength(1);
      expect(page.meta.total).toBe(1);
      expect(await countIndicatorsIn(target.recordId)).toBe(2);
    });
  });

  describe('concurrency', () => {
    it('lets only one of two simultaneous registrations of the same indicator through', async () => {
      const body = level(
        WellbeingDimension.LIFE_PROJECT,
        'GOALS_MOTIVATION',
        WellbeingLevel.LOW,
      );
      const results = await raceWithRecordLock(
        () => [
          wellbeing.register(recordId, body, operator),
          wellbeing.register(recordId, body, operator),
        ],
        2,
      );
      const saved = results.filter((result) => !(result instanceof Error));
      expect(saved).toHaveLength(1);
      expect(results.find((result) => result instanceof Error)).toBeInstanceOf(
        ConflictException,
      );
      expect(await countIndicators('GOALS_MOTIVATION')).toBe(1);
    });

    it('chains two simultaneous corrections in the audit log: each one sees the previous value', async () => {
      const id = await indicatorId('GOALS_MOTIVATION');
      const results = await raceWithRecordLock(
        () => [
          wellbeing.correct(
            recordId,
            id,
            { scale: WellbeingScale.NUMERIC, value: 2 },
            operator,
          ),
          wellbeing.correct(
            recordId,
            id,
            { scale: WellbeingScale.NUMERIC, value: 5 },
            operator,
          ),
        ],
        2,
      );
      expect(results.some((result) => result instanceof Error)).toBe(false);

      const updates = (await auditRows(id)).filter(
        (row) => row.action === 'UPDATE',
      );
      expect(updates).toHaveLength(2);
      // Transaction timestamps can precede the row lock. Verify the actual chain.
      const first = updates.find((row) => row.old_value?.value === 'LOW');
      const last = updates.find((row) => row !== first);
      expect(first).toBeDefined();
      expect(updates.map((row) => row.new_value.value)).toEqual(
        expect.arrayContaining([2, 5]),
      );
      expect(last?.old_value?.value).toBe(first?.new_value.value);
      const current = await wellbeing.findOne(recordId, id, operator);
      expect(String(last?.new_value.value)).toBe(current.value);
    });

    it('registers one indicator while another one is corrected', async () => {
      const physicalHealthId = await indicatorId('PHYSICAL_HEALTH');
      await Promise.all([
        wellbeing.register(
          recordId,
          level(
            WellbeingDimension.LIFE_PROJECT,
            'ACTION_PLAN',
            WellbeingLevel.MEDIUM,
          ),
          operator,
        ),
        wellbeing.correct(
          recordId,
          physicalHealthId,
          { notes: null },
          operator,
        ),
      ]);
      expect(await countIndicators('ACTION_PLAN')).toBe(1);
    });

    it('refuses a write that was waiting while the record left the editable statuses', async () => {
      const actionPlanId = await indicatorId('ACTION_PLAN');
      const [result] = await raceWithRecordLock(
        () => [
          wellbeing.correct(
            recordId,
            actionPlanId,
            { scale: WellbeingScale.LEVEL, value: WellbeingLevel.HIGH },
            operator,
          ),
        ],
        1,
        (holder) => setRecordStatus(holder, 'CLOSURE_REQUESTED'),
      );
      expect(result).toBeInstanceOf(ConflictException);
      await reopenRecord();

      const { rows } = await db.query(
        `SELECT value FROM ${IES_SCHEMA}.wellbeing_indicators WHERE id = $1`,
        [actionPlanId],
      );
      expect(rows[0]).toEqual({ value: 'MEDIUM' });
    });

    it('refuses a correction that was waiting while the IES closed the period', async () => {
      const physicalHealthId = await indicatorId('PHYSICAL_HEALTH');
      const [result] = await raceWithRecordLock(
        () => [
          wellbeing.correct(
            recordId,
            physicalHealthId,
            { scale: WellbeingScale.NUMERIC, value: 1 },
            operator,
          ),
        ],
        1,
        async (holder) => {
          await holder.query(
            `INSERT INTO public.period_ies_configs (id, period_id, ies_id, closed, closed_at, updated_at)
             VALUES (gen_random_uuid()::text, $1, $2, true, now(), now())
             ON CONFLICT (period_id, ies_id) DO UPDATE SET closed = true, closed_at = now()`,
            [periodId, IES_ID],
          );
        },
      );
      expect(result).toBeInstanceOf(ConflictException);
      // No configuration row existed when the write locked the period: the
      // trigger refuses it once the closure is committed.
      expect((result as ConflictException).message).toContain(
        'period is closed',
      );
      const { rows } = await db.query(
        `SELECT value FROM ${IES_SCHEMA}.wellbeing_indicators WHERE id = $1`,
        [physicalHealthId],
      );
      expect(rows[0]).toEqual({ value: 'MEDIUM' });
    });
  });
  it('persists a second monthly cycle without overwriting the first', async () => {
    const target = await openPeriodWithRecord(
      'WB-INT-2031-1',
      '2031-01-15',
      '2031-06-30',
    );
    const body = level(
      WellbeingDimension.WELLBEING,
      'PHYSICAL_HEALTH',
      WellbeingLevel.MEDIUM,
    );
    try {
      vi.setSystemTime(new Date('2031-01-20T12:00:00-05:00'));
      await wellbeing.configureFrequency(
        target.recordId,
        { months: 1, reason: 'Monthly follow-up' },
        admin,
      );
      await wellbeing.register(target.recordId, body, operator);
      await expect(
        wellbeing.configureFrequency(
          target.recordId,
          { months: 2, reason: 'Change after first reading' },
          admin,
        ),
      ).rejects.toThrow(ConflictException);
      vi.setSystemTime(new Date('2031-02-01T00:00:00-05:00'));
      await wellbeing.register(target.recordId, body, operator);
      await expect(
        wellbeing.register(target.recordId, body, operator),
      ).rejects.toThrow(ConflictException);
      const { rows } = await db.query(
        `SELECT cycle FROM ${IES_SCHEMA}.wellbeing_indicators WHERE tracking_record_id = $1 ORDER BY cycle`,
        [target.recordId],
      );
      expect(rows).toEqual([{ cycle: 1 }, { cycle: 2 }]);
    } finally {
      vi.useRealTimers();
      startClockAt(BEFORE_2027_PERIODS);
    }
  });
});
