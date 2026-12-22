import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { campuses, students } from './catalog.mjs';
import { root, sha } from './evidence.mjs';

export async function verify(db) {
  const summary = {};
  const registered = (await db.query('select id,schema_name from public.ies'))
    .rows;
  const selected = campuses.filter((c) =>
    registered.some((i) => i.id === c.id && i.schema_name === c.schema),
  );
  assert(selected.length, 'No demo campuses');
  for (const c of selected) {
    const ids = students(c).map((s) => s.id);
    const q = async (sql) =>
      (await db.query(sql.replaceAll('@.', c.schema + '.'), [ids])).rows;
    const rows = await q(
      'select id,status from @.beneficiaries where id=any($1)',
    );
    assert.equal(rows.length, c.count, c.tag);
    for (const r of rows) summary[r.status] = (summary[r.status] || 0) + 1;
    const [stats] = await q(`select
 (select count(*) from @.tracking_records where beneficiary_id=any($1)) records,
 (select count(*) from @.self_reports where beneficiary_id=any($1)) reports,
 (select count(*) from @.condonation_plans where beneficiary_id=any($1)) plans,
 (select count(*) from @.condonation_closures where beneficiary_id=any($1) and reopened_at is null) closures,
 (select count(*) from @.risk_assessments where beneficiary_id=any($1)) assessments,
 (select count(*) from @.wellbeing_indicators w join @.tracking_records t on t.id=w.tracking_record_id where t.beneficiary_id=any($1)) indicators,
 (select count(*) from @.alerts where beneficiary_id=any($1)) alerts`);
    const files = await q(
      'select file_path,size_bytes,file_hash from @.evidences where beneficiary_id=any($1)',
    );
    for (const file of files) {
      assert.match(
        file.file_path,
        /^[a-zA-Z0-9-]+\/[0-9]+\/[a-z0-9-]+\.(png|pdf)$/,
      );
      const bytes = await readFile(join(root, file.file_path));
      assert.equal(bytes.length, Number(file.size_bytes));
      assert.equal(sha(bytes), file.file_hash);
    }
    if (c.tag === 'uninorte') {
      assert.equal(files.length, 21);
      assert.equal(+stats.records, 2);
      assert.equal(+stats.reports, 4);
      assert.equal(+stats.indicators, 24);
      assert.deepEqual(
        (
          await q(
            'select final_grade::text from @.tracking_records where beneficiary_id=any($1) order by period_id',
          )
        ).map((r) => Number(r.final_grade)),
        [3.38, 4.29],
      );
    }
    const invalid =
      await q(`select t.id from @.tracking_records t join @.beneficiaries b on b.id=t.beneficiary_id
 join public.academic_periods p on t.period_id=p.id
 where b.id=any($1) and (b.admission_date>p.end_date or t.semester>b.current_semester
 or (p.status='CLOSED' and t.status<>'CLOSED')
 or (t.status in ('CLOSED','CLOSURE_REQUESTED') and (t.final_grade is null or (select count(*) from @.cutoff_grades g where g.tracking_record_id=t.id and g.status='SUBMITTED')<>3))
 or (select count(distinct dimension) from @.risk_assessments r where r.period_id=t.period_id and r.beneficiary_id=b.id)<>5)`);
    assert.equal(
      invalid.length,
      0,
      'Invalid records ' + JSON.stringify(invalid.slice(0, 3)),
    );
    assert.equal(
      +stats.closures,
      rows.filter((r) => r.status === 'GRADUATED').length,
    );
    const wrong =
      await q(`select p.id from @.condonation_plans p where p.beneficiary_id=any($1) and p.status in ('COMPLETED','REPORT_SUBMITTED') and
 (p.intensity_hours<>(select coalesce(sum(e.hours),0) from @.activity_executions e join @.plan_activities a on a.id=e.plan_activity_id where a.plan_id=p.id)
 or not exists(select from @.evidences f where f.plan_id=p.id and f.status='ACCEPTED'))`);
    assert.equal(wrong.length, 0, 'Inconsistent hours or evidence');
    console.log(c.tag, { ...stats, files: files.length });
  }
  console.log('Demo students', summary);
}
