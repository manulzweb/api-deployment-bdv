import assert from 'node:assert/strict';
import { admin, supervisor, students, periods, programs } from './catalog.mjs';
import { account } from './setup.mjs';
import { academic, promote } from './academic.mjs';
import { wellbeing } from './wellbeing.mjs';
import { assess } from './risk.mjs';
import { plan } from './plans.mjs';
import { uuid } from './evidence.mjs';

// Table and column names come exclusively from the builders in this directory.
async function flush(db, table, rows) {
  if (!rows?.length) return;
  const columns = Object.keys(rows[0]).join(',');
  for (let i = 0; i < rows.length; i += 1000) {
    const data = rows.slice(i, i + 1000);
    const conflict =
      table === 'audit_logs' ? 'ON CONFLICT (id) DO NOTHING' : '';
    try {
      await db.query(
        `INSERT INTO ${table} (${columns}) SELECT ${columns} FROM jsonb_populate_recordset(null::${table},$1) ${conflict}`,
        [JSON.stringify(data)],
      );
    } catch (e) {
      e.message = table + ': ' + e.message;
      throw e;
    }
  }
}
async function reset(db, ids) {
  // Only exact fixture IDs in the four historical schemas. Retain accounts,
  // the beneficiary index and the append-only audit trail.
  await db.query(
    "update tracking_records set status='CORRECTION_PENDING',return_comment='Rebuild simulated history',closed_at=null where beneficiary_id=any($1) and status='CLOSED'",
    [ids],
  );
  for (const [table, clause] of [
    [
      'alert_actions',
      'alert_id in (select id from alerts where beneficiary_id=any($1))',
    ],
    [
      'self_report_answers',
      'self_report_id in (select id from self_reports where beneficiary_id=any($1))',
    ],
    ...[
      'tasks',
      'alerts',
      'risk_assessments',
      'self_report_reminders',
      'self_reports',
      'evidences',
      'condonation_closures',
      'condonation_plans',
      'interviews',
      'promotion_exceptions',
      'promotion_evaluations',
      'promotions',
      'tracking_records',
      'beneficiary_status_history',
    ].map((t) => [t, 'beneficiary_id=any($1)']),
  ])
    await db.query('delete from ' + table + ' where ' + clause, [ids]);
}

function history(ctx) {
  const { s, c, add, audit } = ctx;
  let prev = null;
  function change(status, cause, date, reason, actor = c.op) {
    const at = date + 'T15:00Z';
    add('beneficiary_status_history', {
      id: s.id + '-' + date,
      beneficiary_id: s.id,
      previous_status: prev,
      new_status: status,
      cause,
      reason,
      effective_date: date,
      changed_by_id: actor,
      created_at: at,
    });
    audit(
      'beneficiary',
      s.id,
      at,
      { status, cause },
      actor,
      prev ? 'STATUS_CHANGE' : 'CREATE',
      reason,
      prev ? { status: prev } : null,
    );
    prev = status;
  }
  change('ACTIVE', null, periods[s.start].start, 'Ingreso al programa');
  if (!s.v && s.k === 12) {
    change('SUSPENDED', 'SUSPENSION', '2026-07-01', 'Pausa temporal');
    change('ACTIVE', null, '2026-07-11', 'Reintegro aprobado');
  }
  if (s.grad) {
    change(
      'GRADUATED',
      'GRADUATION',
      '2026-06-29',
      'Finalización del programa',
      admin,
    );
    change(
      'GRADUATED',
      'CONDONATION',
      '2026-07-03',
      'Acta de condonación',
      supervisor,
    );
  } else if (!s.active) {
    if (s.cause === 'BENEFIT_LOSS')
      change(
        'SUSPENDED',
        'SUSPENSION',
        '2026-07-01',
        'Incumplimiento en revisión',
      );
    change(
      s.status,
      s.cause,
      '2026-07-10',
      s.cause === 'WITHDRAWAL'
        ? 'Retiro voluntario'
        : s.cause === 'BENEFIT_LOSS'
          ? 'Pérdida confirmada por el comité'
          : 'Pausa académica registrada',
      s.cause === 'BENEFIT_LOSS' ? admin : c.op,
    );
  }
}

async function campus(db, c, form, hash, rebuild) {
  await db.query('SET LOCAL search_path TO ' + c.schema + ', public');
  const roster = students(c);
  const ids = roster.map((s) => s.id);
  const existing = (
    await db.query(
      'select id,document_number,email from beneficiaries where id=any($1) for update',
      [ids],
    )
  ).rows;
  if (!rebuild && existing.length === ids.length && ids.length) return;
  if (rebuild) {
    assert(c.historical);
    for (const row of existing) {
      const s = roster.find((s) => s.id === row.id);
      assert(
        row.document_number === s.doc && row.email === s.email,
        'Refusing to replace a modified identity',
      );
    }
  } else assert(!existing.length, 'Partial demo found');
  const configs = (
    await db.query(
      'update public.period_ies_configs set closed=false where ies_id=$1 and period_id=any($2) and closed returning id',
      [c.id, periods.slice(0, 7).map((p) => p.id)],
    )
  ).rows;
  if (rebuild && existing.length) await reset(db, ids);
  const batches = new Map(),
    finish = [];
  const add = (table, row) => {
    if (!batches.has(table)) batches.set(table, []);
    batches.get(table).push(row);
  };
  for (const s of roster) {
    const audit = (
      entity,
      entityId,
      at,
      value,
      actor = c.op,
      action = 'CREATE',
      reason = null,
      old = null,
    ) => {
      add('audit_logs', {
        id: uuid([c.id, entity, entityId, at, action].join('/')),
        user_id: actor,
        user_role:
          actor === admin
            ? 'ADMIN'
            : actor === supervisor
              ? 'SUPERVISOR'
              : actor === s.user
                ? 'STUDENT'
                : 'IES_OPERATOR',
        ies_id: c.id,
        action,
        entity,
        entity_id: entityId,
        student_id: s.id,
        old_value: old,
        new_value: value,
        reason,
        created_at: at,
      });
    };
    const ctx = { c, s, form, finish, add, audit };
    history(ctx);
    let semester = s.grad ? 4 + s.start : 1,
      previous = [];
    for (const p of periods.slice(s.start, s.active ? 8 : 7)) {
      const term = { ...ctx, p, key: s.id + '-' + p.code };
      const a = await academic(term, semester);
      const w = await wellbeing(term, a);
      const service = await plan(term);
      const decision = promote(term, a, w.trends.some(Boolean));
      previous = assess(term, a, w, service, decision, previous);
      if (decision) semester = decision.next;
    }
    const start = periods[s.start];
    const created = start.start + 'T14:00Z';
    await db.query(
      `insert into beneficiaries(id,full_name,document_number,email,phone,sex,origin_school,program_id,current_semester,admission_date,cohort_year,status,status_cause,created_at,updated_at)
 values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
 on conflict(id) do update set status=excluded.status,status_cause=excluded.status_cause,current_semester=excluded.current_semester,program_id=excluded.program_id,updated_at=excluded.updated_at`,
      [
        s.id,
        s.name,
        s.doc,
        s.email,
        '300' + s.doc.slice(-7),
        s.v || s.k % 2 === 0 ? 'FEMALE' : 'MALE',
        'IED Horizonte ' + (1 + (s.k % 13)),
        s.program,
        semester,
        start.start,
        start.y,
        s.status,
        s.cause,
        created,
        start.i === 7
          ? created
          : s.active
            ? '2026-07-13T16:00Z'
            : '2026-07-10T16:00Z',
      ],
    );
    await account(
      db,
      hash,
      s.user,
      s.name,
      s.email,
      'STUDENT',
      c.id,
      s.id,
      s.active,
      created,
    );
    if (rebuild)
      await db.query(
        'update public."user" set status=$1 where id=$2 and "studentId"=$3',
        [s.active ? 'ACTIVE' : 'INACTIVE', s.user, s.id],
      );
  }
  for (const table of [
    'beneficiary_status_history',
    'tracking_records',
    'cutoff_grades',
    'english_records',
    'subject_records',
    'wellbeing_frequencies',
    'wellbeing_indicators',
    'interviews',
    'self_reports',
    'self_report_answers',
    'self_report_reminders',
    'condonation_plans',
    'condonation_plan_versions',
    'plan_activities',
    'activity_executions',
    'evidences',
    'condonation_closures',
    'risk_assessments',
    'alerts',
    'alert_history',
    'tasks',
    'alert_actions',
  ])
    await flush(db, table, batches.get(table));
  await db.query(
    `update tracking_records t set status=r.status,closed_at=r.closed_at,return_comment=r.return_comment from jsonb_populate_recordset(null::tracking_records,$1) r where r.id=t.id`,
    [JSON.stringify(finish)],
  );
  await db.query(
    'update public.period_ies_configs set closed=true where id=any($1)',
    [configs.map((r) => r.id)],
  );
  for (const p of periods.slice(c.historical ? 0 : 6, 7)) {
    const when = p.date(6, 26) + 'T15:00Z';
    await db.query(
      `insert into public.period_ies_configs(id,period_id,ies_id,closed,closed_at,closing_reason,created_at,updated_at) values($1,$2,$3,true,$4,'Validación de fichas completada',$4,$4) on conflict(id) do nothing`,
      [c.id + '-' + p.code, p.id, c.id, when],
    );
  }
  for (const table of [
    'promotion_evaluations',
    'promotion_exceptions',
    'promotions',
    'audit_logs',
  ])
    await flush(db, table, batches.get(table));
  // Risk was computed synchronously from exactly these observations.
  await db.query(
    'delete from public.risk_jobs where ies_id=$1 and beneficiary_id=any($2) and period_id=any($3)',
    [c.id, ids, periods.map((p) => p.id)],
  );
  console.log(c.tag, ids.length, 'students', finish.length, 'records');
}
export async function populate(db, selected, hash, rebuild) {
  const form = (
    await db.query(
      'select id,questions,trend_bands as "trendBands" from self_report_forms where id=$1',
      ['demo-form'],
    )
  ).rows[0];
  for (const q of form.questions) q.id = q.questionId;
  // The temporary staging status is never visible outside the transaction.
  const past = periods.slice(0, 7).map((p) => p.id);
  await db.query(
    "update academic_periods set status='SCHEDULED' where id=any($1) and status='CLOSED'",
    [past],
  );
  for (const campusInfo of selected)
    await campus(db, campusInfo, form, hash, rebuild);
  await db.query('SET LOCAL search_path TO public');
  const entries = [];
  function log(
    entity,
    id,
    time,
    details,
    iesId = null,
    action = 'CREATE',
    owner = admin,
  ) {
    entries.push({
      id: uuid([entity, id, time, action].join('/')),
      user_id: owner,
      user_role: owner === admin ? 'ADMIN' : 'IES_OPERATOR',
      ies_id: iesId,
      action,
      entity,
      entity_id: id,
      new_value: details,
      created_at: time,
    });
  }
  for (const p of periods) {
    log('academic_period', p.id, p.date(1, 3) + 'T12:00Z', {
      code: p.code,
      status: 'SCHEDULED',
    });
    log(
      'academic_period',
      p.id,
      p.start + 'T10:00Z',
      { status: 'OPEN' },
      null,
      'STATUS_CHANGE',
    );
    if (p.i < 7)
      log(
        'academic_period',
        p.id,
        p.date(6, 27) + 'T10:00Z',
        { status: 'CLOSED' },
        null,
        'STATUS_CHANGE',
      );
  }
  for (const c of selected) {
    const d = (c.historical ? '2023' : '2026') + '-01-05T15:00Z';
    log('ies', c.id, d, { name: c.name }, c.id);
    log('user', c.op, d, { role: 'IES_OPERATOR' }, c.id);
    log('grading_model', c.id + '-model', d, { modelType: 'CUTOFFS' }, c.id);
    log(
      'grading_model_version',
      c.id + '-v1',
      d,
      { status: 'PUBLISHED' },
      c.id,
      'STATUS_CHANGE',
    );
    for (let j = 1; j <= c.programs; j++)
      log('program', c.id + '-p' + j, d, { name: programs[j - 1] }, c.id);
    for (const p of periods.slice(c.historical ? 0 : 6, 7)) {
      log(
        'period_ies_config',
        c.id + '-' + p.code,
        p.date(6, 24) + 'T16:00Z',
        { periodId: p.id, closureRequested: true },
        c.id,
        'STATUS_CHANGE',
        c.op,
      );
      log(
        'period_ies_config',
        c.id + '-' + p.code,
        p.date(6, 26) + 'T15:00Z',
        { periodId: p.id, closed: true },
        c.id,
        'STATUS_CHANGE',
      );
    }
  }
  await flush(db, 'audit_logs', entries);
  await db.query(
    "update academic_periods set status='CLOSED',updated_at=(end_date::date+interval '1 day'*(27-extract(day from end_date))+interval '5 hours') where id=any($1) and status='SCHEDULED'",
    [past],
  );
}
