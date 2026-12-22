import { assertValidAnswers } from '../../dist/modules/self-reports/rules/self-report-answers.js';
import { calculateTrend } from '../../dist/modules/self-reports/rules/trend-scoring.js';
import { evidence } from './evidence.mjs';

const keys = [
  'PHYSICAL_HEALTH',
  'EMOTIONAL_SOCIAL',
  'GOALS_MOTIVATION',
  'ACTION_PLAN',
];
const valentina = [
  [4, 2, 3, 2],
  [4, 3, 3, 3],
  [4, 4, 4, 4],
  [4, 4, 4, 4],
  [5, 4, 5, 5],
  [5, 5, 5, 5],
];
const meetings = [
  [
    2,
    20,
    'Adaptación universitaria',
    'Se acuerda participar en un grupo de estudio para facilitar la integración.',
  ],
  [
    4,
    15,
    'Rendimiento inicial',
    'Se programan tutorías semanales para reforzar las bases de programación.',
  ],
  [
    6,
    8,
    'Revisión del compromiso',
    'Las tutorías mejoraron la participación y los resultados.',
  ],
  [
    2,
    18,
    'Nuevas metas',
    'Se acuerda orientar a estudiantes de primer semestre.',
  ],
  [
    5,
    10,
    'Seguimiento integral',
    'Se confirma estabilidad académica y participación comunitaria.',
  ],
];
function submit(form, target) {
  const selected = [];
  for (const q of form.questions) {
    if (
      q.conditionOptionId &&
      !selected.some((a) => a.optionId === q.conditionOptionId)
    )
      continue;
    if (q.responseType === 'OPEN_TEXT')
      selected.push({
        questionId: q.id,
        text: 'Agradecería acompañamiento para organizar mi tiempo de estudio.',
      });
    else {
      const option = q.options.reduce((a, b) =>
        Math.abs(a.score - target) <= Math.abs(b.score - target) ? a : b,
      );
      selected.push({ questionId: q.id, optionId: option.id });
    }
  }
  const answers = assertValidAnswers(form, selected);
  return { answers, trend: calculateTrend(form, answers) };
}
export async function wellbeing(ctx, a) {
  const { p, s, c, key, add, audit, form } = ctx;
  const { date: d, h } = p;
  const shared = { beneficiary_id: s.id, period_id: p.id };
  const cycles = [],
    trends = [];
  add('wellbeing_frequencies', { tracking_record_id: key, months: 2 });
  for (let j = 0; j < 3; j++) {
    const at = d(2 + j * 2, 8) + 'T14:00Z';
    const values = keys.map((indicator, i) => {
      const value = String(
        s.v
          ? valentina[h * 3 + j][i]
          : a.excellent
            ? 5
            : a.low
              ? 2 + (j % 2)
              : Math.min(5, 3 + ((s.k + i + j) % 3) + Math.floor(p.i / 4)),
      );
      const dimension = i < 2 ? 'WELLBEING' : 'LIFE_PROJECT';
      add('wellbeing_indicators', {
        id: key + '-w' + j + i,
        tracking_record_id: key,
        indicator,
        dimension,
        value,
        scale: 'NUMERIC',
        cycle: j + 1,
        registered_by_id: c.op,
        updated_by_id: c.op,
        notes:
          (+value < 3
            ? 'Requiere acompañamiento en '
            : 'Avance verificado en ') +
          [
            'hábitos saludables',
            'integración social',
            'metas profesionales',
            'plan de estudio',
          ][i] +
          '.',
        created_at: at,
        updated_at: at,
      });
      return { indicator, value, dimension };
    });
    cycles.push(values);
    audit('wellbeing_indicator', key + '-w' + j + '0', at, {
      cycle: j + 1,
      trackingRecordId: key,
    });
  }
  for (const [i, w] of p.windows.entries()) {
    add('self_report_reminders', {
      ...shared,
      window_name: w.name,
      kind: 'OPENING',
      sent_at: d(i ? 6 : 3, 1) + 'T13:00Z',
    });
    if (
      !s.v &&
      !s.grad &&
      !a.excellent &&
      ((s.k === 8 && p.i === 7 && i === 1) ||
        (s.k * 17 + p.i * 7 + i * 21) % 100 < 30 - 3 * p.i)
    )
      continue;
    const id = key + '-r' + i,
      at = d(i ? 6 : 3, i ? (h ? 15 : 12) : h ? 16 : 18) + 'T15:00Z';
    const { answers, trend } = submit(
      form,
      s.v
        ? [1, 3, 3, 4][h * 2 + i]
        : a.low
          ? 1
          : a.excellent
            ? 4
            : 3 + ((s.k + i) % 2),
    );
    trends[i] = trend;
    add('self_reports', {
      id,
      ...shared,
      window_name: w.name,
      form_id: form.id,
      trend,
      submitted_at: at,
    });
    for (const ans of answers)
      add('self_report_answers', {
        id: id + '-' + ans.questionId,
        self_report_id: id,
        question_id: ans.questionId,
        option_id: ans.optionId,
        answer_text: ans.answerText,
        created_at: at,
      });
    audit(
      'self_report',
      id,
      at,
      { windowName: w.name, periodId: p.id },
      s.user,
    );
  }
  const list = s.v
    ? h
      ? meetings.slice(3)
      : meetings.slice(0, 3)
    : a.low
      ? [meetings[1], meetings[2]]
      : s.k % 2 === 0 && !a.excellent
        ? [meetings[4]]
        : [];
  for (const [j, [month, day, purpose, content]] of list.entries()) {
    const date = d(month, day),
      at = date + 'T13:00Z',
      id = key + '-int' + j;
    add('interviews', {
      id,
      ...shared,
      interviewee_role: 'TEACHER',
      purpose,
      content: s.v
        ? content
        : a.low
          ? 'Se revisa el compromiso de asistencia y refuerzo académico.'
          : content,
      interview_date: date,
      registered_by_id: c.op,
      created_at: at,
      updated_at: at,
    });
    audit('interview', id, at, { purpose });
    if (s.v)
      await evidence(ctx, 'Acta de entrevista', date, { interview_id: id }, [
        purpose,
        content,
      ]);
  }
  return { cycles, trends, list };
}
