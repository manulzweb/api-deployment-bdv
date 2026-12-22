import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { checkEvidenceFile } from '../../dist/modules/evidences/rules/evidence-file.js';
import { supervisor } from './catalog.mjs';
export const root = process.env.FILE_STORAGE_DIR || 'storage';
export const sha = (data) => createHash('sha256').update(data).digest('hex');
export function uuid(key) {
  const s = sha(key);
  return [
    s.slice(0, 8),
    s.slice(8, 12),
    '4' + s.slice(13, 16),
    'a' + s.slice(17, 20),
    s.slice(20, 32),
  ].join('-');
}
// One-page mock documents. Offsets count WinAnsi bytes.
function pdf(lines) {
  const body = [
    '0.05 0.22 0.29 rg 0 720 612 72 re f',
    '0.15 0.64 0.54 rg 45 514 518 3 re f',
  ];
  for (const [i, t] of lines.entries()) {
    const hex = Buffer.from(t, 'latin1').toString('hex');
    body.push(
      `BT /F1 ${[15, 21, 13, 14, 12, 13, 13, 13, 12][i] ?? 11} Tf ${i ? '0.06 0.19 0.25' : '1 1 1'} rg 46 ${[749, 662, 625, 575, 546, 460, 425, 390, 355][i] ?? 100} Td <${hex}> Tj ET`,
    );
  }
  const stream = body.join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ];
  let out = '%PDF-1.4\n',
    xref = 'xref\n0 6\n0000000000 65535 f \n';
  objects.forEach((o, i) => {
    xref += String(out.length).padStart(10, '0') + ' 00000 n \n';
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  return Buffer.from(
    out +
      xref +
      'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' +
      out.length +
      '\n%%EOF\n',
  );
}
export async function evidence(
  ctx,
  type,
  when,
  links,
  lines,
  picture = null,
  status = 'ACCEPTED',
) {
  const { c, s, p, key, add, audit } = ctx;
  const image = picture !== null;
  const data = image
    ? await readFile(new URL('./records/' + picture + '.png', import.meta.url))
    : pdf([
        'BECA DE TU VIDA    /    REGISTRO DE DEMOSTRACIÓN',
        type,
        c.name,
        s.name,
        'Documento ' + s.doc + '    /    ' + p.code + '    /    ' + when,
        ...lines.slice(0, 4),
        ...Array(4 - lines.slice(0, 4).length).fill(''),
        'Datos ficticios. Sin validez académica ni administrativa.',
      ]);
  const id = uuid(key + type + when + picture + sha(data)),
    file = id + (image ? '.png' : '.pdf');
  const path = join(c.tax, s.doc, file);
  const check = checkEvidenceFile({
    content: data,
    originalName: file,
    mimeType: image ? 'image/png' : 'application/pdf',
  });
  assert(check.valid, check.problem);
  await mkdir(join(root, c.tax, s.doc), { recursive: true, mode: 0o700 });
  try {
    await writeFile(join(root, path), data, { flag: 'wx', mode: 0o600 });
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
    assert(
      (await readFile(join(root, path))).equals(data),
      'Existing evidence differs: ' + file,
    );
  }
  const uploaded = when + 'T14:00Z';
  const owner = image ? s.user : c.op;
  add('evidences', {
    id,
    beneficiary_id: s.id,
    period_id: p.id,
    plan_id: null,
    activity_execution_id: null,
    interview_id: null,
    tracking_record_id: null,
    ...links,
    evidence_type: type,
    description: lines[0],
    file_path: path,
    file_format: check.format,
    size_bytes: data.length,
    file_hash: sha(data),
    status,
    review_comment:
      status === 'REJECTED' ? 'Falta firma del responsable.' : null,
    reviewed_by_id: supervisor,
    reviewed_at: when + 'T18:00Z',
    uploaded_by_id: owner,
    uploaded_at: uploaded,
  });
  audit(
    'evidence',
    id,
    uploaded,
    { evidenceType: type },
    owner,
    'EVIDENCE_UPLOAD',
  );
  audit(
    'evidence',
    id,
    when + 'T18:00Z',
    { status },
    supervisor,
    'STATUS_CHANGE',
  );
}
