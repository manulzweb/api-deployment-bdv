import fs from 'node:fs';
const src=fs.readFileSync('prisma/tenant/migrations/20261215000100_grading_rules/migration.sql','utf8').split('\n');
const fn=src.slice(53,121).join('\n'); // lines 54..121
let body=fn.replace('CREATE FUNCTION bdv_tracking_record_valid()','CREATE OR REPLACE FUNCTION bdv_tracking_record_valid()');
const before="  IF NEW.status IN ('CLOSURE_REQUESTED', 'CLOSED') AND EXISTS (";
if(!body.includes(before)) throw new Error('anchor');
body=body.replace(before,"  IF NEW.status IN ('CLOSURE_REQUESTED', 'CLOSED')\n    AND NOT EXISTS (\n      SELECT 1 FROM beneficiaries b WHERE b.id = NEW.beneficiary_id AND b.status <> 'ACTIVE'\n    )\n    AND EXISTS (");
const head=`-- A beneficiary who is no longer ACTIVE (suspended, withdrawn or graduated) has
-- a pending sheet closed without grades: nothing is invented, and the sheet
-- is frozen. Reactivation returns it for correction (CLOSED to CORRECTION_PENDING,
-- already allowed). Every other rule of the trigger stays as it was.
`;
fs.mkdirSync('prisma/tenant/migrations/20261222090000_close_sheets_of_inactive_beneficiaries',{recursive:true});
fs.writeFileSync('prisma/tenant/migrations/20261222090000_close_sheets_of_inactive_beneficiaries/migration.sql',head+body+'\n');
