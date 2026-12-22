import { PureGradeCalculator } from '../../dist/modules/academic-tracking/rules/grade-calculator.js';
import { evaluatePromotionRules } from '../../dist/modules/promotions/rules/promotion-evaluator.rules.js';
import { admin, rules } from './catalog.mjs';
import { evidence } from './evidence.mjs';

const calculator = new PureGradeCalculator();
const subjects = [
  ['Programación', 'Algoritmos'],
  ['Gestión', 'Contabilidad'],
  ['Desarrollo humano', 'Neurociencia'],
  ['Derecho civil', 'Derecho público'],
  ['Logística', 'Procesos'],
];
export async function academic(ctx, semester) {
  const { s, c, p, key, add, audit } = ctx;
  const { date: d, h } = p,
    current = p.i === 7;
  const { v, k } = s;
  const exception = !v && k === 4 && p.i === 6;
  const low =
    !v &&
    !s.grad &&
    (exception ||
      k === 3 ||
      (k === 2 && p.i === 5) ||
      (k > 20 && (k * 11 + p.i * 17) % 100 < 19 - p.i * 1.6));
  const excellent = !v && (k === 1 || (k === 2 && current));
  const pending = !v && current && (k === 10 || (k > 20 && k % 29 === 1));
  const returned = !v && current && (k === 11 || (k > 20 && k % 23 === 2));
  const base = low
    ? 25
    : excellent
      ? 48
      : Math.min(
          47,
          31 +
            Math.floor(p.i * 0.7) +
            [0, 0, 4, 1, -1, 0][c.index] +
            ((k * 13 + p.i * 7) % 8),
        );
  const grades = v
    ? h
      ? [4, 4.3, 4.5]
      : [2.8, 3.4, 3.8]
    : [base - 2, base, base + 2].map((n) => n / 10);
  const attendance = v
    ? h
      ? 97
      : 84
    : low
      ? 70 + (k % 8)
      : excellent
        ? 99
        : Math.min(100, 80 + p.i * 2 + ((k * 3) % 12));
  const failed = low ? 2 : 0,
    english = v ? (h ? 4.4 : 3.5) : low ? 2.7 : base / 10;
  const versionId = c.id + '-v1';
  const components = [30, 30, 40].map((weightPct, i) => ({
    id: versionId + '-c' + (i + 1),
    weightPct,
    position: i + 1,
  }));
  const version = {
    components,
    cutoffConfig: { gradeType: 'WEIGHTED' },
    scaleMin: 0,
    scaleMax: 5,
    passingGrade: 3,
    riskThreshold: 3.3,
    tracksAttendance: true,
    minAttendancePct: 80,
    tracksFailedSubjects: true,
    maxFailedSubjects: 2,
  };
  const cutoffs = components.slice(0, pending ? 2 : 3).map(({ id }, i) => ({
    componentId: id,
    status: 'SUBMITTED',
    progressPct: null,
    grade: grades[i],
  }));
  const calc = (n) =>
    calculator.calculate({
      model: { modelType: 'CUTOFFS' },
      version,
      cutoffGrades: cutoffs.slice(0, n),
      attendancePct: attendance,
      failedSubjects: failed,
    });
  const { estimatedGrade, finalGrade, normalizedGrade, academicStatus } =
    calc(3);
  const status = !current
    ? 'CLOSED'
    : pending
      ? 'OPEN'
      : returned
        ? 'CORRECTION_PENDING'
        : v || k % 4 === 0
          ? 'CLOSURE_REQUESTED'
          : 'CLOSED';
  const end = d(6, 19) + 'T14:00Z',
    begin = p.start + 'T16:00Z';
  const observations = v
    ? h
      ? 'Mayor autonomía académica y participación en talleres de tecnología.'
      : 'Superó las dificultades iniciales de adaptación con tutorías semanales.'
    : low
      ? 'Inasistencias y dificultades en dos asignaturas. Se acordaron tutorías.'
      : pending
        ? 'Pendiente entrega del tercer corte.'
        : 'Seguimiento de asistencia y rendimiento satisfactorio.';
  add('tracking_records', {
    id: key,
    beneficiary_id: s.id,
    period_id: p.id,
    program_id: s.program,
    semester,
    version_id: versionId,
    estimated_grade: estimatedGrade,
    final_grade: finalGrade,
    normalized_grade: normalizedGrade,
    academic_status: academicStatus,
    attendance_pct: attendance,
    failed_subjects: failed,
    merits:
      v && h
        ? 'Monitoría de programación y reconocimiento por liderazgo comunitario'
        : excellent
          ? 'Excelencia académica'
          : null,
    observations,
    recommendations: low
      ? 'Mantener reuniones semanales con el tutor.'
      : 'Continuar el plan de estudio acordado.',
    created_at: begin,
    updated_at: end,
  });
  audit('tracking_record', key, begin, { semester, status: 'OPEN' });
  for (const [i, g] of cutoffs.entries()) {
    const day = d([3, 5, 6][i], [19, 16, 16][i]),
      at = day + 'T15:00Z';
    const correction = v && !h && i === 1;
    const id = key + '-c' + i;
    add('cutoff_grades', {
      id,
      tracking_record_id: key,
      component_id: g.componentId,
      grade: g.grade,
      graded_on: day,
      status: g.status,
      submitted_at: at,
      registered_by_id: c.op,
      correction_reason: correction
        ? 'Se verificó la nota según el acta docente.'
        : null,
      created_at: at,
      updated_at: at,
    });
    if (correction) audit('cutoff_grade', id, day + 'T14:00Z', { grade: 3.2 });
    audit(
      'cutoff_grade',
      id,
      at,
      { grade: g.grade, status: g.status },
      c.op,
      correction ? 'UPDATE' : 'CREATE',
      correction ? 'Ajuste según acta docente.' : null,
      correction ? { grade: 3.2 } : null,
    );
  }
  const statuses = [];
  const names = [
    ...subjects[Number(s.program.split('-p')[1]) - 1],
    'Comunicación',
    'Estadística',
    'Ética',
  ];
  for (const [i, name] of names.entries()) {
    const grade = pending
      ? null
      : low
        ? [1.6, 1.75, 3.1, 3.1, 3.05][i]
        : Math.min(5, Number((finalGrade + (i - 2) * 0.08).toFixed(2)));
    const result = pending ? 'IN_PROGRESS' : grade < 3 ? 'FAILED' : 'PASSED';
    statuses.push(result);
    add('subject_records', {
      id: key + '-m' + i,
      tracking_record_id: key,
      name: name + ' ' + semester,
      credits: 3,
      grade,
      status: result,
      created_at: begin,
      updated_at: d(6, 16) + 'T17:00Z',
    });
  }
  add('english_records', {
    id: key + '-en',
    tracking_record_id: key,
    applies: true,
    grade: english,
    passed: english >= 3,
    language_level: semester < 3 ? 'A2' : 'B1',
    created_at: begin,
    updated_at: d(6, 15) + 'T15:00Z',
  });
  if (v || k % 4 === 0)
    await evidence(
      ctx,
      'Certificado de notas',
      d(6, 17),
      { tracking_record_id: key },
      [
        'Semestre ' + semester,
        'Cortes ' + cutoffs.map((g) => g.grade).join(' / '),
        'Promedio ' + (finalGrade ?? 'en curso'),
        'Inglés ' + english,
      ],
    );
  if (v) {
    await evidence(ctx, 'Asistencia', d(6, 17), { tracking_record_id: key }, [
      'Asistencia certificada del ' + attendance + ' %',
      'Periodo ' + p.code,
    ]);
    await evidence(
      ctx,
      'Informe de seguimiento',
      d(6, 18),
      { tracking_record_id: key },
      [observations, 'Promedio ' + finalGrade + ' / 5'],
    );
  }
  if (!pending)
    audit(
      'tracking_record',
      key,
      d(6, 18) + 'T18:00Z',
      { status: 'CLOSURE_REQUESTED', finalGrade },
      c.op,
      'STATUS_CHANGE',
    );
  if (status === 'CLOSED' || returned)
    audit(
      'tracking_record',
      key,
      end,
      { status },
      admin,
      'STATUS_CHANGE',
      returned ? 'Completar observaciones de la ficha.' : null,
    );
  ctx.finish.push({
    id: key,
    status,
    closed_at: status === 'CLOSED' ? end : null,
    return_comment: returned ? 'Completar observaciones de la ficha.' : null,
  });
  return {
    versionId,
    calc,
    cutoffs,
    low,
    excellent,
    exception,
    semester,
    source: {
      estimated: estimatedGrade,
      final: finalGrade,
      normalized: normalizedGrade,
      attendance,
      failed,
      english: english >= 3,
      status: academicStatus,
      subjects: statuses,
      cutoffs: cutoffs.length,
    },
  };
}

export function promote(ctx, a, submitted) {
  const { s, c, p, key, add, audit } = ctx;
  if (p.i === 7) return null;
  const { source: b, semester, exception } = a;
  const { computedClassification: cls, evaluatedRules } =
    evaluatePromotionRules({
      metrics: {
        trackingStatus: 'CLOSED',
        finalGrade: b.final,
        normalizedGrade: b.normalized,
        failedSubjects: b.failed,
        attendancePct: b.attendance,
        academicStatus: b.status,
        englishPassed: b.english,
        selfReportSubmitted: submitted,
      },
      globalRules: rules,
      modelRules: [],
    });
  const dates = p.date(6, 27),
    at = dates + 'T13:00Z';
  const shared = { beneficiary_id: s.id, period_id: p.id };
  add('promotion_evaluations', {
    id: key + '-eval',
    ...shared,
    tracking_record_id: key,
    current_semester: semester,
    program_duration_semesters: 10,
    computed_classification: cls,
    effective_classification: cls,
    evaluated_rules: evaluatedRules,
    evaluated_at: at,
    updated_at: at,
  });
  if (exception)
    add('promotion_exceptions', {
      id: key + '-exc',
      evaluation_id: key + '-eval',
      ...shared,
      reason: 'Plan de nivelación acreditado ante el comité.',
      status: 'APPROVED',
      requested_by_id: c.op,
      requested_at: dates + 'T14:00Z',
      reviewed_by_id: admin,
      reviewed_at: dates + 'T17:00Z',
      review_comment: 'Compromiso de recuperación aprobado.',
      created_at: at,
      updated_at: dates + 'T17:00Z',
    });
  const result = exception
    ? 'EXCEPTION_APPROVED'
    : cls === 'ELIGIBLE'
      ? 'PROMOTED'
      : 'NOT_PROMOTED';
  const next = Math.min(10, semester + Number(result !== 'NOT_PROMOTED'));
  const when = p.date(6, 28) + 'T14:00Z';
  add('promotions', {
    id: key + '-prom',
    ...shared,
    tracking_record_id: key,
    previous_semester: semester,
    new_semester: next,
    result,
    evaluated_rules: evaluatedRules,
    registered_by_id: c.op,
    approved_by_id: exception ? admin : null,
    created_at: when,
  });
  audit(
    'promotion',
    key + '-prom',
    when,
    { result, previousSemester: semester, newSemester: next },
    c.op,
    'PROMOTION',
  );
  return { result, next };
}
