/**
 * Loads into a new installation the universities of the programme and their
 * degrees, the grading models of the templates and the self-report form. Runs in the migrate job of every deploy, before the schemas of
 * the IES are created. A university already registered with its NIT is left
 * exactly as it is, so what people edit is never replaced.
 *
 * Sources of each NIT and duration: docs/database/base-data.md.
 */
import { config } from 'dotenv';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import pg from 'pg';

config({ path: ['.env', '../.env'], quiet: true });

// The schedule is not in the sources: every degree starts as a day one.
const UNIVERSITIES = [
  {
    name: 'Universidad del Norte',
    taxId: '890101681-9',
    schema: 'ies_universidad_del_norte',
    programs: [
      ['Derecho', 10],
      ['Psicología', 10],
      ['Ingeniería Industrial', 10],
      ['Contaduría Pública', 8],
      ['Ingeniería de Sistemas', 10],
    ],
  },
  {
    name: 'Universidad Simón Bolívar',
    taxId: '890104633-9',
    schema: 'ies_universidad_simon_bolivar',
    programs: [
      ['Derecho', 9],
      ['Psicología', 9],
      ['Ingeniería Industrial', 9],
      ['Contaduría Pública', 9],
      ['Ingeniería de Sistemas', 9],
    ],
  },
  {
    name: 'Universidad Libre',
    taxId: '860013798-5',
    schema: 'ies_universidad_libre',
    programs: [
      ['Derecho', 10],
      ['Medicina', 12],
      ['Ingeniería Industrial', 8],
      ['Contaduría Pública', 8],
      ['Ingeniería de Sistemas', 8],
    ],
  },
  {
    name: 'Universidad de la Costa',
    taxId: '890103741-1',
    schema: 'ies_universidad_de_la_costa',
    programs: [
      ['Derecho', 10],
      ['Psicología', 10],
      ['Ingeniería Industrial', 8],
      ['Contaduría Pública', 8],
      ['Ingeniería de Sistemas', 10],
    ],
  },
] as const;

/**
 * The templates of section 4.3 of the functional design (M1 to M4 and the
 * average), as DRAFT models: publishing them needs an administrator, who does
 * not exist yet. Same values as grading-model-templates.ts.
 */
const GRADING_MODELS = [
  {
    code: 'CUTOFFS_3_WEIGHTED',
    name: '3 cortes ponderados',
    cutoffs: { gradeType: 'WEIGHTED', projectProgress: null },
    components: [
      ['Primer corte', 30],
      ['Segundo corte', 30],
      ['Corte final', 40],
    ],
  },
  {
    code: 'CUTOFFS_3_CUMULATIVE',
    name: '3 cortes acumulativos',
    cutoffs: { gradeType: 'CUMULATIVE', projectProgress: null },
    components: [
      ['Corte 1', null],
      ['Corte 2', null],
      ['Corte 3', null],
    ],
  },
  {
    code: 'CUTOFFS_3_PROGRESS',
    name: '3 cortes con porcentaje de avance',
    cutoffs: { gradeType: 'PROGRESS', projectProgress: true },
    components: [
      ['Corte 1', null],
      ['Corte 2', null],
      ['Corte 3', null],
    ],
  },
  {
    code: 'SINGLE_GRADE_DIRECT',
    name: 'Nota final única',
    singleGrade: { mode: 'DIRECT', averageType: null },
    components: [['Nota final', null]],
  },
  {
    code: 'SINGLE_GRADE_AVERAGE_3',
    name: 'Promedio de 3 notas',
    singleGrade: { mode: 'AVERAGE', averageType: 'SIMPLE' },
    components: [
      ['Nota 1', null],
      ['Nota 2', null],
      ['Nota 3', null],
    ],
  },
] as const;

async function loadGradingModels(client: pg.Client): Promise<number> {
  let loaded = 0;
  for (const model of GRADING_MODELS) {
    const id = randomUUID();
    const versionId = randomUUID();
    const { rowCount } = await client.query(
      `INSERT INTO public.grading_models (id, code, name, model_type, updated_at)
       VALUES ($1, $2, $3, $4, now()) ON CONFLICT (code) DO NOTHING`,
      [
        id,
        model.code,
        model.name,
        'cutoffs' in model ? 'CUTOFFS' : 'SINGLE_GRADE',
      ],
    );
    if (!rowCount) continue;
    loaded += 1;
    // Scale 0 to 5, passing grade 3.0 and one decimal, as every template.
    await client.query(
      `INSERT INTO public.grading_model_versions
         (id, grading_model_id, version, scale_min, scale_max, decimals,
          passing_grade, risk_threshold, periodicity, updated_at)
       VALUES ($1, $2, 1, 0, 5, 1, 3, 3, 'SEMIANNUAL', now())`,
      [versionId, id],
    );
    if ('cutoffs' in model) {
      await client.query(
        `INSERT INTO public.cutoff_configs
           (version_id, cutoff_count, grade_type, project_progress, updated_at)
         VALUES ($1, $2, $3, $4, now())`,
        [
          versionId,
          model.components.length,
          model.cutoffs.gradeType,
          model.cutoffs.projectProgress,
        ],
      );
    } else {
      await client.query(
        `INSERT INTO public.single_grade_configs
           (version_id, mode, grade_count, average_type, updated_at)
         VALUES ($1, $2, $3, $4, now())`,
        [
          versionId,
          model.singleGrade.mode,
          model.components.length,
          model.singleGrade.averageType,
        ],
      );
    }
    for (const [index, [name, weight]] of model.components.entries()) {
      await client.query(
        `INSERT INTO public.grading_model_components
           (id, version_id, position, name, weight_pct, updated_at)
         VALUES ($1, $2, $3, $4, $5, now())`,
        [randomUUID(), versionId, index + 1, name, weight],
      );
    }
  }
  return loaded;
}

/**
 * The 26 questions of the bank as version 1 of the form, only when there is
 * no form at all. The same file the development seed uses: its scores and
 * trend bands are pending approval.
 */
async function loadSelfReportForm(client: pg.Client): Promise<number> {
  const { rowCount } = await client.query(
    'SELECT 1 FROM public.self_report_forms LIMIT 1',
  );
  if (rowCount) return 0;
  await client.query(
    await readFile(
      new URL('../prisma/seeds/form.sql', import.meta.url),
      'utf8',
    ),
  );
  return 1;
}

const databaseUrl = process.env['DATABASE_URL'];
if (!databaseUrl) throw new Error('DATABASE_URL is required.');

const client = new pg.Client({ connectionString: databaseUrl });
await client.connect();
try {
  await client.query('BEGIN');
  let loaded = 0;
  for (const university of UNIVERSITIES) {
    const id = randomUUID();
    const { rowCount } = await client.query(
      `INSERT INTO public.ies (id, name, tax_id, schema_name, updated_at)
       SELECT $1, $2::varchar, $3::varchar, $4::varchar, now()
       WHERE NOT EXISTS (
         SELECT 1 FROM public.ies
         WHERE lower(tax_id) = lower($3) OR lower(name) = lower($2)
            OR schema_name = $4)`,
      [id, university.name, university.taxId, university.schema],
    );
    if (!rowCount) continue;
    loaded += 1;
    for (const [name, semesters] of university.programs) {
      await client.query(
        `INSERT INTO public.programs
           (id, ies_id, name, duration_semesters, schedule, updated_at)
         VALUES ($1, $2, $3, $4, 'DAY', now())`,
        [randomUUID(), id, name, semesters],
      );
    }
  }
  const models = await loadGradingModels(client);
  const forms = await loadSelfReportForm(client);
  await client.query('COMMIT');
  console.log(
    `Base data: ${loaded} universities, ${models} grading models and ${forms} self-report forms added.`,
  );
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  await client.end();
}
