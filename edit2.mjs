import fs from 'node:fs';
const p='src/modules/academic-tracking/academic-tracking.module.ts';
let s=fs.readFileSync(p,'utf8');
s=s.replace("import { TrackingEventsListener }","import { BeneficiaryEventsListener } from './listeners/beneficiary-events.listener.js';\nimport { TrackingEventsListener }");
s=s.replace("    TrackingEventsListener,\n","    TrackingEventsListener,\n    BeneficiaryEventsListener,\n");
fs.writeFileSync(p,s);
