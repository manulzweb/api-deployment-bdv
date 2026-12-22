import { readFile } from 'node:fs/promises';
import { hashPassword } from 'better-auth/crypto';
import assert from 'node:assert/strict';
import { admin, supervisor, programs, periods, rules } from './catalog.mjs';
export async function account(
  db,
  hash,
  id,
  name,
  email,
  role,
  ies = null,
  student = null,
  active = true,
  created = '2023-01-02T15:00Z',
) {
  const { rows } = await db.query(
    `insert into public."user"(id,name,email,"emailVerified",role,"iesId","studentId",status,"createdAt","updatedAt")
 values($1,$2,$3,true,$4,$5,$6,$7,$8,$8) on conflict(id) do nothing returning id`,
    [
      id,
      name,
      email,
      role,
      ies,
      student,
      active ? 'ACTIVE' : 'INACTIVE',
      created,
    ],
  );
  if (rows.length)
    await db.query(
      `insert into public.account(id,"accountId","providerId","userId",password,"createdAt","updatedAt") values($1,$2,'credential',$2,$3,$4,$4)`,
      ['acct-' + id, id, hash, created],
    );
  else {
    const user = (
      await db.query(
        'select email,role,"studentId","iesId" from public."user" where id=$1',
        [id],
      )
    ).rows[0];
    assert.deepEqual(user, { email, role, studentId: student, iesId: ies });
  }
}
export async function setup(db, campuses) {
  const pass = process.env.SEED_PASSWORD;
  assert(pass?.length >= 8, 'Set SEED_PASSWORD (8+ characters)');
  const hash = await hashPassword(pass);
  const q = (sql, ...args) =>
    db.query(sql + ' ON CONFLICT(id) DO NOTHING', args);
  await account(db, hash, admin, 'Daniela Pardo', 'admin@example.com', 'ADMIN');
  await account(
    db,
    hash,
    supervisor,
    'Andrés Molina',
    'supervisor@example.com',
    'SUPERVISOR',
  );
  for (const p of periods) {
    await q(
      `insert into academic_periods(id,code,start_date,end_date,grade_deadline,grade_cutoff_windows,self_report_windows,status,created_at,updated_at)
 values($1,$2,$3,$4,$5,$6,$7,$8,$9,$9)`,
      p.id,
      p.code,
      p.start + 'T05:00Z',
      p.end + 'T23:59:59-05:00',
      p.date(6, 30) + 'T23:59:59-05:00',
      JSON.stringify(p.cutoffs),
      JSON.stringify(p.windows),
      p.i === 7 ? 'OPEN' : 'SCHEDULED',
      p.date(1, 3) + 'T12:00Z',
    );
  }
  for (const r of rules)
    await q(
      `insert into promotion_rules(id,indicator,operator,value,blocking,created_at,updated_at) values($1,$2,$3,$4,true,'2023-01-04','2023-01-04')`,
      r.id,
      r.indicator,
      r.operator,
      r.value,
    );
  if (
    !(await db.query("select 1 from self_report_forms where id='demo-form'"))
      .rowCount
  )
    await db.query(
      await readFile(new URL('./form.sql', import.meta.url), 'utf8'),
    );
  for (const c of campuses) {
    const y = c.historical ? 2023 : 2026,
      d = y + '-01-05T15:00Z';
    await q(
      `insert into ies(id,name,tax_id,schema_name,status,contact_info,created_at,updated_at) values($1,$2,$3,$4,'ACTIVE',$5,$6,$6)`,
      c.id,
      c.name,
      c.tax,
      c.schema,
      {
        contactName: c.operator,
        email: 'operator.' + c.tag + '@example.com',
        phone: '+57300000000' + c.index,
        address: 'Sede de demostración, Barranquilla',
        website: 'https://example.com/' + c.tag,
      },
      d,
    );
    assert.equal(
      (await db.query('select schema_name from ies where id=$1', [c.id]))
        .rows[0].schema_name,
      c.schema,
    );
    await account(
      db,
      hash,
      c.op,
      c.operator,
      'operator.' + c.tag + '@example.com',
      'IES_OPERATOR',
      c.id,
      null,
      true,
      d,
    );
    for (let j = 1; j <= c.programs; j++)
      await q(
        `insert into programs(id,ies_id,name,duration_semesters,schedule,active,created_at,updated_at) values($1,$2,$3,10,'DAY',true,$4,$4)`,
        c.id + '-p' + j,
        c.id,
        programs[j - 1],
        d,
      );
    const v = c.id + '-v1';
    await q(
      `insert into grading_models(id,code,name,model_type,created_at,updated_at) values($1,$2,$3,'CUTOFFS',$4,$4)`,
      c.id + '-model',
      c.tag.toUpperCase() + '_DEMO',
      c.name + ' · Tres cortes',
      d,
    );
    const created = await db.query(
      `insert into grading_model_versions(id,grading_model_id,version,scale_min,scale_max,decimals,passing_grade,risk_threshold,periodicity,tracks_attendance,min_attendance_pct,english_mode,english_passing_grade,tracks_merits,tracks_failed_subjects,max_failed_subjects,created_at,updated_at)
 values($1,$2,1,0,5,2,3,3.3,'SEMIANNUAL',true,80,'EXTRACURRICULAR',3,true,true,2,$3,$3) on conflict(id) do nothing`,
      [v, c.id + '-model', d],
    );
    if (created.rowCount) {
      await db.query(
        "insert into cutoff_configs(version_id,cutoff_count,grade_type,created_at,updated_at) values($1,3,'WEIGHTED',$2,$2)",
        [v, d],
      );
      for (let n = 1; n <= 3; n++)
        await q(
          `insert into grading_model_components(id,version_id,position,name,weight_pct,created_at,updated_at) values($1,$2,$3,$4,$5,$6,$6)`,
          v + '-c' + n,
          v,
          n,
          'Corte ' + n,
          n === 3 ? 40 : 30,
          d,
        );
      await db.query(
        "update grading_model_versions set status='PUBLISHED',published_by_id=$1,published_at=$2 where id=$3",
        [admin, d, v],
      );
    }
    await q(
      `insert into ies_grading_models(id,ies_id,version_id,from_period_id,registered_by_id,registered_at) values($1,$2,$3,$4,$5,$6)`,
      c.id + '-assignment',
      c.id,
      v,
      'demo-' + y + '-1',
      admin,
      d,
    );
  }
  return hash;
}
