import { supervisor } from './catalog.mjs';
import { evidence } from './evidence.mjs';

export async function plan(ctx) {
  const { s, c, p, key, add, audit } = ctx;
  const { date: d, h } = p,
    current = p.i === 7;
  const special = current && !s.v;
  const rejected = special && (s.k === 5 || s.k % 31 === 13);
  const reviewing = special && !rejected && s.k % 13 === 0;
  const incomplete =
    special && !rejected && !reviewing && (s.k === 6 || s.k % 8 === 3);
  const declined = (s.v && !h) || rejected;
  const status = rejected
    ? 'REJECTED'
    : reviewing
      ? 'IN_REVIEW'
      : incomplete
        ? 'IN_PROGRESS'
        : current && (s.v || s.k % 3 === 1)
          ? 'REPORT_SUBMITTED'
          : 'COMPLETED';
  const id = key + '-plan',
    approved = !rejected && !reviewing;
  const corrected = declined && approved;
  const title = h
    ? 'Inclusión y formación tecnológica'
    : 'Acompañamiento escolar comunitario';
  const labels = h
    ? [
        'Herramientas digitales',
        'Acompañamiento comunitario',
        'Talleres de tecnología',
      ]
    : [
        'Tutorías de matemáticas',
        'Alfabetización digital',
        'Talleres educativos',
      ];
  const activities = labels.map((description, i) => ({
    description,
    catalogItemId: [
      'activity-workshops',
      'activity-support-days',
      'activity-academic-project',
    ][i],
    committedHours: (h ? [20, 12, 8] : [16, 12, 12])[i],
  }));
  const created = d(1, 22) + 'T13:00Z',
    approvedAt = approved ? d(1, 30) + 'T15:00Z' : null;
  const startDate = d(2, 1),
    endDate = d(6, 12),
    modality = 'Servicio comunitario';
  const reason =
    'Especificar el alcance de las tutorías y la distribución de horas.';
  const content = {
    periodId: p.id,
    modality,
    year: p.y,
    observations: title,
    durationValue: 40,
    durationUnit: 'HOURS',
    intensityHours: 40,
    startDate,
    endDate,
    activities,
  };
  add('condonation_plans', {
    id,
    beneficiary_id: s.id,
    period_id: p.id,
    modality,
    year: p.y,
    description: title,
    duration_value: 40,
    duration_unit: 'HOURS',
    intensity_hours: 40,
    start_date: startDate,
    end_date: endDate,
    status,
    review_notes: rejected
      ? reason
      : status === 'COMPLETED'
        ? 'Horas y entregables verificados.'
        : null,
    version: corrected ? 2 : 1,
    rejection_count: +declined,
    traffic_light: status === 'COMPLETED' ? 'GREEN' : null,
    created_by_id: c.op,
    approved_by_id: approved ? supervisor : null,
    approved_at: approvedAt,
    created_at: created,
    updated_at: approved ? d(6, 16) + 'T16:00Z' : d(1, 25) + 'T14:00Z',
  });
  audit('condonation_plan', id, created, {
    status: 'DRAFT',
    observations: title,
  });
  for (let v = 1; v <= (corrected ? 2 : 1); v++) {
    const denied = v === 1 && declined;
    const sent = d(1, v === 1 ? 23 : 28) + 'T15:00Z';
    add('condonation_plan_versions', {
      id: id + '-v' + v,
      plan_id: id,
      version: v,
      content: denied
        ? { ...content, observations: 'Apoyo a la comunidad' }
        : content,
      status: denied ? 'REJECTED' : reviewing ? 'IN_REVIEW' : 'APPROVED',
      comment: denied ? reason : null,
      submitted_by_id: c.op,
      submitted_at: sent,
    });
    audit(
      'condonation_plan',
      id,
      sent,
      { status: 'IN_REVIEW', version: v },
      c.op,
      'STATUS_CHANGE',
    );
    if (!reviewing)
      audit(
        'condonation_plan',
        id,
        denied ? d(1, 25) + 'T14:00Z' : approvedAt,
        { status: denied ? 'REJECTED' : 'APPROVED', version: v },
        supervisor,
        'STATUS_CHANGE',
        denied ? reason : null,
      );
  }
  let completed = 0,
    accepted = 0;
  for (const [i, a] of activities.entries()) {
    const aid = id + '-a' + i,
      exec = aid + '-run';
    add('plan_activities', {
      id: aid,
      plan_id: id,
      catalog_item_id: a.catalogItemId,
      description: a.description,
      committed_hours: a.committedHours,
      created_at: created,
      updated_at: created,
    });
    if (!approved || (incomplete && i === 2)) continue;
    const day = d([3, 4, 6][i], 10);
    const times = a.committedHours / 4;
    for (let j = 0; j < times; j++) {
      const date = d([3, 4, 6][i], 10 - times + 1 + j);
      add('activity_executions', {
        id: exec + j,
        plan_activity_id: aid,
        executed_on: date,
        hours: 4,
        description: a.description + ' · Jornada ' + (j + 1),
        created_at: date + 'T13:00Z',
        updated_at: date + 'T13:00Z',
      });
      completed += 4;
    }
    if (s.v) {
      await evidence(
        ctx,
        'Registro de actividad',
        day,
        { plan_id: id, activity_execution_id: exec + (times - 1) },
        [a.description],
        3 * h + i,
      );
      accepted++;
    }
  }
  if (approved) {
    const lines = activities.map(
      (a) => a.description + ' · ' + a.committedHours + ' horas',
    );
    const bad = incomplete && s.k % 2 === 0;
    await evidence(
      ctx,
      incomplete ? 'Avance de actividades' : 'Certificado de servicio',
      d(6, 11),
      { plan_id: id },
      [title, ...(incomplete ? lines.slice(0, 2) : lines)],
      null,
      bad ? 'REJECTED' : 'ACCEPTED',
    );
    if (!bad) accepted++;
    audit(
      'condonation_plan',
      id,
      d(3, 6) + 'T14:00Z',
      { status: 'IN_PROGRESS' },
      c.op,
      'STATUS_CHANGE',
    );
    if (!incomplete) {
      if (s.v) {
        await evidence(
          ctx,
          'Informe de actividades',
          d(6, 13),
          { plan_id: id },
          ['40 horas ejecutadas de 40 previstas', ...lines],
        );
        accepted++;
      }
      audit(
        'condonation_plan',
        id,
        d(6, 14) + 'T15:00Z',
        { status: 'REPORT_SUBMITTED', completedHours: completed },
        c.op,
        'STATUS_CHANGE',
      );
      if (status === 'COMPLETED')
        audit(
          'condonation_plan',
          id,
          d(6, 16) + 'T16:00Z',
          { status },
          supervisor,
          'STATUS_CHANGE',
        );
    }
  }
  if (s.grad && p.i === 6)
    add('condonation_closures', {
      id: id + '-act',
      plan_id: id,
      beneficiary_id: s.id,
      closed_by_id: supervisor,
      reason:
        'Egreso acreditado. Cumplimiento de los planes y soportes verificado.',
      completed_hours: completed,
      committed_hours: 40,
      accepted_evidences: accepted,
      closed_at: '2026-07-03T15:00Z',
    });
  return {
    status,
    committed: 40,
    completed,
    rejections: +declined,
    approved: accepted,
  };
}
