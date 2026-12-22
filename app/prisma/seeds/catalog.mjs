// Names and scores describe synthetic scenarios only.
export const campuses = [
  [
    'uninorte',
    'Universidad del Norte',
    '890101681-9',
    1,
    'Carolina Martínez',
    3,
  ],
  [
    'unisimon',
    'Universidad Simón Bolívar',
    '890104633-9',
    0,
    'Santiago Herrera',
    3,
  ],
  ['cuc', 'Universidad de la Costa', '890103741-1', 85, 'Natalia Ríos', 5],
  ['unilibre', 'Universidad Libre', '860013798-5', 65, 'Luis Pérez', 5],
  ['uac', 'Universidad Autónoma del Caribe', '890101776-7', 55, 'Ana Gómez', 4],
  ['metro', 'Universidad Metropolitana', '890105361-5', 45, 'Felipe Torres', 4],
].map(([tag, name, tax, count, operator, programs], index) => ({
  tag,
  name,
  tax,
  count,
  operator,
  programs,
  index,
  id: 'demo-' + tag,
  schema: 'ies_demo_' + tag,
  op: 'demo-op-' + tag,
  historical: index >= 2,
}));
export const programs = [
  'Ingeniería de Sistemas',
  'Administración de Empresas',
  'Psicología',
  'Derecho',
  'Ingeniería Industrial',
];
export const admin = 'demo-admin',
  supervisor = 'demo-supervisor';
export const periods = Array.from({ length: 8 }, (_, i) => {
  const y = 2023 + Math.floor(i / 2),
    h = i % 2,
    code = y + '-' + (h + 1);
  const date = (month, day) =>
    y +
    '-' +
    String(month + h * 6).padStart(2, '0') +
    '-' +
    String(day).padStart(2, '0');
  const window = (m, day, name) => ({
    name,
    startDate: date(m, 1) + 'T05:00:00.000Z',
    endDate: date(m, day + 1) + 'T04:59:59.000Z',
  });
  return {
    i,
    y,
    h,
    code,
    date,
    id: 'demo-' + code,
    start: date(1, h ? 13 : 19),
    end: date(6, h ? 23 : 20),
    windows: [
      window(3, 20, h ? 'Septiembre' : 'Marzo'),
      window(6, 18, h ? 'Diciembre' : 'Junio'),
    ],
    cutoffs: [3, 5, 6].map((m, k) => ({
      ...window(m, [24, 20, 17][k], 'Corte ' + (k + 1)),
      cutoffOrder: k + 1,
    })),
  };
});
export const rules = [
  {
    id: 'demo-grade',
    indicator: 'final_grade',
    operator: '>=',
    value: 3,
    blocking: true,
  },
  {
    id: 'demo-failed',
    indicator: 'failed_subjects',
    operator: '<=',
    value: 2,
    blocking: true,
  },
];
const cohorts = [25, 25, 30, 30, 35, 35, 35, 35].flatMap((n, k) =>
  Array(n).fill(k),
);
const names = [
  'Sara',
  'Daniel',
  'Isabella',
  'Samuel',
  'Lucía',
  'Nicolás',
  'Juliana',
  'Carlos',
  'Mariana',
  'Andrés',
  'Sofía',
  'Mateo',
  'Paula',
  'Juan',
  'Camila',
  'David',
  'Laura',
  'Simón',
  'Inés',
  'Felipe',
  'Natalia',
  'Julián',
  'Ana',
  'José',
  'Clara',
  'Mario',
];
const family = [
  'Vega',
  'Martínez',
  'Pérez',
  'Gómez',
  'Mendoza',
  'Díaz',
  'García',
  'Orozco',
  'Reyes',
  'Jiménez',
  'Herrera',
  'Torres',
  'Rojas',
  'Mejía',
  'Duarte',
  'Pardo',
  'Rivera',
];
// A permutation keeps cohorts spread across the four campuses.
export function students(c) {
  const base = campuses.slice(2, c.index).reduce((n, x) => n + x.count, 0);
  return Array.from({ length: c.count }, (_, j) => {
    const v = !c.historical,
      n = j + 1,
      k = base + j,
      slot = (k * 73 + 7) % 250;
    const start = v ? 6 : cohorts[slot];
    // Twenty early entrants finish semester ten in June 2026.
    const rank = (slot * 37) % 215;
    const status =
      v || slot >= 215
        ? 'ACTIVE'
        : rank < 20
          ? 'GRADUATED'
          : rank < 40
            ? 'WITHDRAWN'
            : rank < 65
              ? 'SUSPENDED'
              : 'ACTIVE';
    const cause =
      {
        GRADUATED: 'CONDONATION',
        SUSPENDED: rank % 3 ? 'SUSPENSION' : 'DEFERRAL',
        WITHDRAWN: rank % 2 ? 'WITHDRAWAL' : 'BENEFIT_LOSS',
      }[status] ?? null;
    const name = v
      ? 'Valentina Rodríguez Martínez'
      : names[k % 26] +
        ' ' +
        family[(k * 5 + Math.floor(k / 26)) % 17] +
        ' ' +
        family[(k * 7 + 3) % 17];
    const id = (v ? 'demo-' : 'hist-') + c.tag + '-' + n;
    return {
      v,
      k,
      n,
      start,
      status,
      cause,
      id,
      name,
      active: status === 'ACTIVE',
      grad: status === 'GRADUATED',
      user: 'user-' + id,
      email: 'beca.' + c.tag + '.' + n + '@example.com',
      doc: String(v ? 1094000001 : 1095000001 + k),
      program: c.id + '-p' + (v ? 1 : 1 + (k % c.programs)),
    };
  });
}
