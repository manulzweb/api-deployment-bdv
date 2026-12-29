/**
 * Loads the universities of the programme and their degrees into a new
 * installation. Runs in the migrate job of every deploy, before the schemas of
 * the IES are created. A university already registered with its NIT is left
 * exactly as it is, so what people edit is never replaced.
 *
 * Sources of each NIT and duration: docs/database/base-data.md.
 */
import { config } from 'dotenv';
import { randomUUID } from 'node:crypto';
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
  await client.query('COMMIT');
  console.log(`Base data: ${loaded} universities added.`);
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  await client.end();
}
