import fs from 'node:fs';
const p='test/academic-tracking.integration-spec.ts';
let s=fs.readFileSync(p,'utf8');
function rep(a,b){ if(!s.includes(a)) throw new Error('missing: '+a.slice(0,60)); s=s.replace(a,()=>b); }
rep("import { TenantTransactionRunner } from '../src/common/ports/tenant-transaction-runner.js';","import { EventPublisher } from '../src/common/ports/event-publisher.js';\nimport { TenantTransactionRunner } from '../src/common/ports/tenant-transaction-runner.js';");
rep("import { AuditModule }","import {\n  BENEFICIARY_REGISTERED_EVENT,\n  BENEFICIARY_STATUS_CHANGED_EVENT,\n} from '../src/modules/beneficiaries/beneficiaries.types.js';\nimport { AuditModule }");
// append new test before final closing
const idx=s.lastIndexOf('});');
const add=`
  it('opens the sheet of a new beneficiary with the inherited model and no-information risk, and closes and resumes it with the status', async () => {
    const period = await periods.create(
      {
        code: 'INT-2029-1',
        startDate: new Date('2029-01-15T05:00:00Z'),
        endDate: new Date('2029-06-30T23:59:59-05:00'),
        gradeDeadline: new Date('2029-07-15T23:59:59-05:00'),
        gradeCutoffWindows: [],
        selfReportWindows: [],
      },
      admin,
    );
    const avgTemplate = GRADING_MODEL_TEMPLATES.find(
      (item) => item.key === 'AVERAGE',
    );
    if (!avgTemplate) throw new Error('AVERAGE template missing');
    const createdModel = await gradingModels.create(
      {
        ...structuredClone(avgTemplate.body),
        code: 'INT_AVG_STATUS',
        components: [
          { name: 'Grade 1', weightPct: null, required: true },
          { name: 'Grade 2', weightPct: null, required: true },
        ],
      },
      admin,
    );
    const published = await publication.publish(createdModel.version.id, admin);
    await assignments.assign(
      IES_ID,
      {
        versionId: published.version.id,
        fromPeriodId: period.id,
        programId: null,
        reason: 'Status effects test assignment',
      },
      admin,
    );
    await lifecycle.open(period.id, admin);
    await listener.waitForPending();

    // Registered after the period opened: no sheet exists yet.
    const newcomerId = 'ben-tracking-newcomer';
    await db.query(
      \`INSERT INTO \${IES_SCHEMA}.beneficiaries
         (id, full_name, document_number, email, phone, origin_school, program_id, current_semester, admission_date, cohort_year, status, status_cause, updated_at)
       VALUES ($1, 'Newcomer', 'INT-DOC-3', 'newcomer@example.com', '3001112255', 'School C', $2, 1, '2029-01-20', 2029, 'ACTIVE', NULL, now())\`,
      [newcomerId, PROGRAM_ID],
    );
    const events = app.get(EventPublisher);
    const registered = {
      beneficiaryId: newcomerId,
      iesId: IES_ID,
      programId: PROGRAM_ID,
      cohortYear: 2029,
      userId: admin.id,
      occurredAt: new Date().toISOString(),
    };
    await events.publish(BENEFICIARY_REGISTERED_EVENT, registered);
    await events.publish(BENEFICIARY_REGISTERED_EVENT, registered);

    const sheetOf = async () => {
      const { rows } = await db.query(
        \`SELECT id, version_id, status, closed_at, final_grade
           FROM \${IES_SCHEMA}.tracking_records WHERE beneficiary_id = $1 AND period_id = $2\`,
        [newcomerId, period.id],
      );
      return rows;
    };
    let sheets = await sheetOf();
    expect(sheets).toHaveLength(1);
    expect(sheets[0].version_id).toBe(published.version.id);

    // The sheet queues the initial assessment: "no information".
    await app.get(RiskWorker).drain();
    const { rows: risk } = await db.query(
      \`SELECT level FROM \${IES_SCHEMA}.risk_assessments
        WHERE beneficiary_id = $1 AND period_id = $2 AND dimension = 'OVERALL'\`,
      [newcomerId, period.id],
    );
    expect(risk.map((row) => row.level)).toEqual(['NO_DATA']);

    // Withdrawal: the pending sheet is closed with no grade, once.
    await db.query(
      \`UPDATE \${IES_SCHEMA}.beneficiaries SET status = 'WITHDRAWN', status_cause = 'WITHDRAWAL' WHERE id = $1\`,
      [newcomerId],
    );
    const changed = {
      beneficiaryId: newcomerId,
      iesId: IES_ID,
      from: 'ACTIVE',
      to: 'WITHDRAWN',
      effectiveDate: '2029-03-01',
      userId: admin.id,
      occurredAt: new Date().toISOString(),
    };
    await events.publish(BENEFICIARY_STATUS_CHANGED_EVENT, changed);
    await events.publish(BENEFICIARY_STATUS_CHANGED_EVENT, changed);
    sheets = await sheetOf();
    expect(sheets[0].status).toBe('CLOSED');
    expect(sheets[0].closed_at).not.toBeNull();
    expect(sheets[0].final_grade).toBeNull();
    const audited = async () =>
      (
        await db.query(
          \`SELECT count(*)::int AS n FROM public.audit_logs
            WHERE entity = 'tracking_records' AND entity_id = $1 AND action = 'STATUS_CHANGE'\`,
          [sheets[0].id],
        )
      ).rows[0].n;
    expect(await audited()).toBe(1);

    // Back to ACTIVE (through SUSPENDED): the sheet returns for correction.
    await db.query(
      \`UPDATE \${IES_SCHEMA}.beneficiaries SET status = 'ACTIVE', status_cause = NULL WHERE id = $1\`,
      [newcomerId],
    );
    await events.publish(BENEFICIARY_STATUS_CHANGED_EVENT, {
      ...changed,
      from: 'SUSPENDED',
      to: 'ACTIVE',
    });
    sheets = await sheetOf();
    expect(sheets[0].status).toBe('CORRECTION_PENDING');
    expect(sheets[0].closed_at).toBeNull();
    expect(await audited()).toBe(2);
  });
`;
s=s.slice(0,idx)+add.replace(/^\n/,'\n')+s.slice(idx);
fs.writeFileSync(p,s);
