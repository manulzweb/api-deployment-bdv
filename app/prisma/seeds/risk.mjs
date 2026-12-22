import { calculateRisk } from '../../dist/modules/risk/rules/calculate-risk.js';
import { collectSignals } from '../../dist/modules/risk/rules/collect-signals.js';
import { initialPolicy } from '../../dist/modules/risk/rules/risk-defaults.js';
import { uuid } from './evidence.mjs';
export function assess(ctx, a, w, plan, promotion, previous) {
  const { p, s, key, add } = ctx;
  const early = s.v && !p.h;
  if (p.i === 7 && w.trends.filter(Boolean).length < 2) {
    const missing = p.windows.filter((_, i) => !w.trends[i]).map((x) => x.name);
    followUp(
      ctx,
      null,
      null,
      p.date(6, 19),
      'Autorreportes pendientes · ' + missing.join(', '),
      false,
    );
  }
  for (const stage of s.v ? [0, 1] : [1]) {
    const first = stage === 0;
    const academic = { ...a.source, indicators: w.cycles[first ? 0 : 2] };
    if (first) {
      const one = a.calc(1);
      Object.assign(academic, {
        cutoffs: 1,
        estimated: one.estimatedGrade,
        final: null,
        normalized: null,
        status: one.academicStatus,
        subjects: [],
        english: null,
        failed: null,
      });
    }
    const signals = collectSignals({
      academic,
      scale: { min: 0, max: 5 },
      report: first ? w.trends[0] : (w.trends[1] ?? w.trends[0]),
      promotion: first ? null : promotion?.result,
      interviews: first ? 1 : w.list.length,
      plans: first
        ? [{ ...plan, status: 'IN_PROGRESS', completed: 16, approved: 1 }]
        : [plan],
    });
    const results = calculateRisk(
      {
        cutoffs: academic.cutoffs,
        signals,
        rules: [],
        versionId: a.versionId,
        policy: initialPolicy,
      },
      previous,
    );
    const date = first ? p.date(3, 20) : p.date(6, p.i === 7 ? 20 : 28);
    const at = date + 'T18:00Z';
    for (const r of results) {
      const id = key + '-risk' + stage + r.dimension;
      add('risk_assessments', {
        id,
        beneficiary_id: s.id,
        period_id: p.id,
        dimension: r.dimension,
        level: r.level,
        score: r.score,
        trend: r.trend,
        applied_rules: r.appliedRules,
        calculated_at: at,
      });
      if (
        first &&
        early &&
        ['ACADEMIC', 'WELLBEING', 'LIFE_PROJECT', 'CONDONATION'].includes(
          r.dimension,
        )
      ) {
        const action = {
          ACADEMIC: 'Tutorías de programación',
          WELLBEING: 'Entrevista de adaptación',
          LIFE_PROJECT: 'Definir metas semanales',
          CONDONATION: 'Revisar ajustes del plan',
        }[r.dimension];
        followUp(ctx, id, r.level, date, action, true);
      } else if (
        !s.v &&
        r.dimension === 'OVERALL' &&
        ['MODERATE', 'HIGH'].includes(r.level) &&
        !a.excellent
      ) {
        followUp(
          ctx,
          id,
          r.level,
          date,
          'Revisión de rendimiento y acompañamiento',
          p.i !== 7 || !s.active,
        );
      }
    }
    previous = results;
  }
  return previous;
}
function followUp(ctx, risk, level, date, reason, closed) {
  const { c, s, p, add, audit } = ctx;
  const id = (risk ?? ctx.key + '-missing') + '-alert',
    created = date + 'T19:00Z';
  const next = new Date(date + 'T15:00Z');
  next.setUTCDate(next.getUTCDate() + 2);
  const due = s.v
    ? p.date(6, 12)
    : closed
      ? next.toISOString().slice(0, 10)
      : p.date(6, 26);
  const completed = closed ? due + 'T16:00Z' : null;
  const closing = {
    closed_at: completed,
    closing_reason: closed
      ? 'Se realizó el acompañamiento y se revisó el compromiso.'
      : null,
  };
  const fields = {
    status: closed ? 'CLOSED' : 'OPEN',
    created_at: created,
    updated_at: completed ?? created,
  };
  add('alerts', {
    id,
    beneficiary_id: s.id,
    risk_assessment_id: risk,
    alert_type: risk ? 'RISK_ESCALATION' : 'SELF_REPORT_MISSING',
    reason,
    period_id: p.id,
    assignee_id: c.op,
    due_date: due,
    notified_at: created,
    ...closing,
    ...fields,
  });
  add('alert_history', {
    id: uuid(id),
    alert_id: id,
    risk_assessment_id: risk,
    level,
    reason,
    created_at: created,
  });
  if (closed)
    add('alert_history', {
      id: uuid(id + '-end'),
      alert_id: id,
      risk_assessment_id: risk,
      level,
      reason: closing.closing_reason,
      created_at: completed,
    });
  const task = {
    alert_id: id,
    description: reason,
    assignee_id: c.op,
    created_by_id: c.op,
    due_date: due,
    ...fields,
  };
  add('alert_actions', {
    id: id + '-action',
    ...task,
    completed_at: completed,
  });
  add('tasks', {
    id: id + '-task',
    beneficiary_id: s.id,
    task_type: 'FOLLOW_UP',
    ...task,
    ...closing,
  });
  audit('alert', id, created, { status: 'OPEN', level });
  if (closed)
    audit(
      'alert',
      id,
      completed,
      { status: 'CLOSED' },
      c.op,
      'STATUS_CHANGE',
      closing.closing_reason,
    );
}
