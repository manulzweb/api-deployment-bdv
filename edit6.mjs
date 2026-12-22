import fs from 'node:fs';
const p='src/modules/academic-tracking/listeners/beneficiary-events.listener.spec.ts';
let s=fs.readFileSync(p,'utf8');
s=s.replace(/      \},\n      \{\},\n    \);/,"      },\n    );").replace(/closedAt: new Date\(\) \},\n      \{\},\n/,"closedAt: new Date() },\n");
s=s.split("(await sheet())!").join("(await sheet()) ?? fail()");
s=s.replace("const IES = 'ies-1';","/** Fails the test where a sheet should exist. */\nfunction fail(): never {\n  throw new Error('Expected a tracking sheet.');\n}\n\nconst IES = 'ies-1';");
fs.writeFileSync(p,s);
