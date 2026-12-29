// Visor local de los diagramas Mermaid de docs/.
//
//   npm run diagramas              sirve el visor en http://127.0.0.1:4173
//   npm run diagramas -- --port 5000
//
// Lee todos los bloques ```mermaid de docs/**/*.md, los agrupa por archivo y los dibuja con la
// librería `mermaid` instalada en docs/node_modules. GitHub ya dibuja estos bloques solo: el visor
// sirve para verlos todos juntos, en local, y para comprobar que ninguno tiene errores de sintaxis
// (botón "Validar todos").
import { createServer } from 'node:http';
import { readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const DOCS_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MODULES_DIR = join(DOCS_DIR, 'node_modules');
const SKIP_DIRS = new Set(['node_modules', 'scripts']);
const FENCE = /```mermaid\n([\s\S]*?)```/g;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
};

/** Every Markdown file under docs/, except dependencies and tooling. */
async function listMarkdown(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const full = join(dir, entry.name);
      if (entry.isDirectory())
        return SKIP_DIRS.has(entry.name) ? [] : listMarkdown(full);
      return entry.name.endsWith('.md') ? [full] : [];
    }),
  );
  return nested.flat();
}

/** The Mermaid blocks of one file, each with the nearest heading above it. */
function extractBlocks(markdown) {
  const blocks = [];
  let heading = '';
  let cursor = 0;
  for (const match of markdown.matchAll(FENCE)) {
    for (const line of markdown.slice(cursor, match.index).split('\n')) {
      const found = /^#{1,4}\s+(.+)$/.exec(line);
      if (found) heading = found[1].trim();
    }
    cursor = match.index + match[0].length;
    blocks.push({ heading, source: match[1].trimEnd() });
  }
  return blocks;
}

async function collectDiagrams() {
  const files = (await listMarkdown(DOCS_DIR)).sort();
  const result = [];
  for (const file of files) {
    const text = await readFile(file, 'utf8');
    const blocks = extractBlocks(text);
    if (blocks.length === 0) continue;
    const title = /^#\s+(.+)$/m.exec(text)?.[1].trim() ?? file;
    result.push({
      path: relative(DOCS_DIR, file).split(sep).join('/'),
      title,
      blocks,
    });
  }
  return result;
}

const PAGE = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Diagramas — Beca de tu Vida</title>
<style>
  :root { color-scheme: light dark; --bg:#fff; --fg:#1b1f24; --muted:#59636e; --line:#d1d9e0; --card:#f6f8fa; --accent:#0969da; }
  @media (prefers-color-scheme: dark) { :root { --bg:#0d1117; --fg:#e6edf3; --muted:#9198a1; --line:#30363d; --card:#151b23; --accent:#4493f8; } }
  * { box-sizing: border-box; }
  body { margin:0; font:15px/1.5 system-ui, sans-serif; background:var(--bg); color:var(--fg); display:grid; grid-template-columns:320px 1fr; min-height:100vh; }
  nav { border-right:1px solid var(--line); padding:16px; position:sticky; top:0; height:100vh; overflow:auto; }
  nav h1 { font-size:16px; margin:0 0 4px; }
  nav p { color:var(--muted); font-size:13px; margin:0 0 12px; }
  nav input { width:100%; padding:7px 9px; border:1px solid var(--line); border-radius:6px; background:var(--bg); color:var(--fg); margin-bottom:10px; }
  nav button { width:100%; padding:8px; border:1px solid var(--line); border-radius:6px; background:var(--card); color:var(--fg); cursor:pointer; margin-bottom:12px; }
  nav button:hover { border-color:var(--accent); }
  nav a { display:block; padding:6px 8px; border-radius:6px; color:var(--fg); text-decoration:none; font-size:13.5px; }
  nav a small { display:block; color:var(--muted); font-size:12px; }
  nav a:hover, nav a.active { background:var(--card); }
  nav a.active { box-shadow: inset 3px 0 0 var(--accent); }
  nav a.bad small { color:#cf222e; }
  main { padding:24px 32px 64px; min-width:0; }
  main > h2 { margin:0 0 4px; }
  .path { color:var(--muted); font-size:13px; margin-bottom:24px; }
  figure { margin:0 0 28px; border:1px solid var(--line); border-radius:10px; background:var(--card); }
  figcaption { padding:10px 14px; border-bottom:1px solid var(--line); font-weight:600; display:flex; justify-content:space-between; gap:12px; }
  figcaption button { border:0; background:none; color:var(--accent); cursor:pointer; font:inherit; font-weight:400; }
  .canvas { padding:16px; overflow:auto; }
  .canvas svg { max-width:100%; height:auto; }
  pre { margin:0; padding:14px; overflow:auto; border-top:1px solid var(--line); font-size:12.5px; }
  .err { color:#cf222e; padding:14px; white-space:pre-wrap; font-family:ui-monospace, monospace; font-size:13px; }
  #report { margin-bottom:20px; padding:12px 14px; border:1px solid var(--line); border-radius:8px; background:var(--card); }
  #report.ok { border-color:#1a7f37; } #report.fail { border-color:#cf222e; }
  @media (max-width: 800px) { body { grid-template-columns:1fr; } nav { position:static; height:auto; border-right:0; border-bottom:1px solid var(--line); } }
</style>
</head>
<body>
<nav>
  <h1>Diagramas</h1>
  <p id="count"></p>
  <input id="filter" type="search" placeholder="Filtrar por archivo o título">
  <button id="validate">Validar todos</button>
  <div id="list"></div>
</nav>
<main>
  <div id="report" hidden></div>
  <h2 id="title"></h2>
  <div class="path" id="path"></div>
  <div id="view"></div>
</main>
<script type="module">
import mermaid from '/node_modules/mermaid/dist/mermaid.esm.min.mjs';

const dark = matchMedia('(prefers-color-scheme: dark)').matches;
mermaid.initialize({ startOnLoad: false, theme: dark ? 'dark' : 'default', securityLevel: 'strict', flowchart: { htmlLabels: true } });

const files = await (await fetch('/diagrams.json')).json();
const total = files.reduce((n, f) => n + f.blocks.length, 0);
document.getElementById('count').textContent = total + ' diagramas en ' + files.length + ' archivos';

const list = document.getElementById('list');
const view = document.getElementById('view');
const status = new Map();
let counter = 0;

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  for (const child of children) node.append(child);
  return node;
}

async function draw(block, canvas) {
  const id = 'd' + counter++;
  try {
    const { svg } = await mermaid.render(id, block.source);
    canvas.innerHTML = svg;
    return null;
  } catch (error) {
    document.getElementById(id)?.remove();
    document.getElementById('d' + id)?.remove();
    const message = String(error?.message ?? error);
    canvas.replaceChildren(el('div', { className: 'err', textContent: message }));
    return message;
  }
}

async function show(index) {
  const file = files[index];
  history.replaceState(null, '', '#' + encodeURIComponent(file.path));
  document.querySelectorAll('nav a').forEach((a, i) => a.classList.toggle('active', i === index));
  document.getElementById('title').textContent = file.title;
  document.getElementById('path').textContent = 'docs/' + file.path + ' · ' + file.blocks.length + ' diagrama(s)';
  view.replaceChildren();
  for (const block of file.blocks) {
    const canvas = el('div', { className: 'canvas', textContent: 'Dibujando…' });
    const source = el('pre', { hidden: true, textContent: block.source });
    const toggle = el('button', { textContent: 'ver código' });
    toggle.onclick = () => { source.hidden = !source.hidden; toggle.textContent = source.hidden ? 'ver código' : 'ocultar código'; };
    view.append(el('figure', {}, el('figcaption', {}, el('span', { textContent: block.heading || file.title }), toggle), canvas, source));
    await draw(block, canvas);
  }
}

files.forEach((file, index) => {
  const link = el('a', { href: '#' + encodeURIComponent(file.path) }, file.title, el('small', { textContent: file.path + ' · ' + file.blocks.length }));
  link.dataset.text = (file.title + ' ' + file.path).toLowerCase();
  link.onclick = (event) => { event.preventDefault(); show(index); };
  list.append(link);
});

document.getElementById('filter').oninput = (event) => {
  const query = event.target.value.toLowerCase();
  list.querySelectorAll('a').forEach((a) => { a.style.display = a.dataset.text.includes(query) ? '' : 'none'; });
};

/** Renders every diagram to catch syntax and layout errors; the result is also kept in window.__validation. */
async function validateAll() {
  const failures = [];
  for (const [index, file] of files.entries()) {
    let bad = 0;
    for (const block of file.blocks) {
      const probe = 'v' + counter++; try { await mermaid.render(probe, block.source); document.getElementById(probe)?.remove(); }
      catch (error) { document.getElementById(probe)?.remove(); document.getElementById('d' + probe)?.remove(); bad++; failures.push({ file: file.path, heading: block.heading, error: String(error?.message ?? error).split('\\n')[0] }); }
    }
    status.set(index, bad);
    const link = list.children[index];
    link.classList.toggle('bad', bad > 0);
  }
  const report = document.getElementById('report');
  report.hidden = false;
  report.className = failures.length ? 'fail' : 'ok';
  report.textContent = failures.length
    ? failures.length + ' de ' + total + ' diagramas con errores: ' + failures.map((f) => f.file + ' («' + f.heading + '»)').join('; ')
    : 'Los ' + total + ' diagramas tienen una sintaxis válida.';
  window.__validation = { total, failures };
  return window.__validation;
}
window.validateAll = validateAll;
document.getElementById('validate').onclick = validateAll;

const wanted = decodeURIComponent(location.hash.slice(1));
const start = Math.max(0, files.findIndex((f) => f.path === wanted));
await show(start);
</script>
</body>
</html>
`;

function parsePort(argv) {
  const index = argv.indexOf('--port');
  const port = index === -1 ? 4173 : Number(argv[index + 1]);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error('Puerto no válido: usa --port <1-65535>.');
  return port;
}

/** Serves only the page, the diagrams and the files under docs/node_modules. */
function createViewer() {
  return createServer(async (request, response) => {
    const send = (status, type, body) => {
      response.writeHead(status, {
        'content-type': type,
        'cache-control': 'no-store',
      });
      response.end(body);
    };
    try {
      const { pathname } = new URL(request.url ?? '/', 'http://localhost');
      if (pathname === '/') return send(200, MIME['.html'], PAGE);
      if (pathname === '/diagrams.json')
        return send(
          200,
          MIME['.json'],
          JSON.stringify(await collectDiagrams()),
        );
      if (pathname.startsWith('/node_modules/')) {
        const target = resolve(DOCS_DIR, `.${decodeURIComponent(pathname)}`);
        if (!target.startsWith(MODULES_DIR + sep) || !existsSync(target))
          return send(404, 'text/plain', 'No encontrado');
        const type = MIME[extname(target)] ?? 'application/octet-stream';
        return send(200, type, await readFile(target));
      }
      return send(404, 'text/plain', 'No encontrado');
    } catch (error) {
      return send(500, 'text/plain', String(error?.message ?? error));
    }
  });
}

if (!existsSync(join(MODULES_DIR, 'mermaid'))) {
  console.error('Falta mermaid. Ejecuta `npm install` dentro de docs/.');
  process.exit(1);
}

const port = parsePort(process.argv.slice(2));
createViewer().listen(port, '127.0.0.1', () => {
  console.log(`Visor de diagramas en http://127.0.0.1:${port}`);
  console.log('Ctrl+C para detenerlo.');
});
