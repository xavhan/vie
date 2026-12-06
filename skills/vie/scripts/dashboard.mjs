// Real-time dashboard for a vie run. Usage: node dashboard.mjs <run.json> [port]
// No dependencies. Merges run.json with the per-journey files (J-007.json) next to it,
// and pushes each new version to browsers (SSE).
import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

const file = process.argv[2];
const port = Number(process.argv[3] ?? 4747);
if (!file) { console.error('usage: node dashboard.mjs <run.json> [port]'); process.exit(1); }
const dir = dirname(file);
const json = p => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };

// A journey file overrides its entry in run.json; its `observed` findings join run.findings.
function read() {
  const run = json(file);
  if (!run) return null;
  const files = readdirSync(dir).filter(f => /^J-\d+\.json$/.test(f)).map(f => json(join(dir, f))).filter(Boolean);
  const byId = Object.fromEntries(files.map(j => [j.id, j]));
  run.journeys = (run.journeys ?? []).map(j => ({ ...j, ...byId[j.id] }));
  const findings = new Map((run.findings ?? []).map(f => [f.id, f]));
  for (const j of files) for (const f of j.observed ?? []) if (!findings.has(f.id)) findings.set(f.id, f);
  run.findings = [...findings.values()];
  return JSON.stringify(run);
}

const clients = new Set();
let last = null;
const push = (res, data) => data && res.write(`data: ${data}\n\n`);
// ponytail: 500 ms polling, fine for steps lasting seconds
setInterval(() => { const d = read(); if (d && d !== last) { last = d; for (const c of clients) push(c, d); } }, 500);

createServer((req, res) => {
  if (req.url === '/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    clients.add(res); push(res, last ?? read());
    req.on('close', () => clients.delete(res));
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(PAGE);
}).listen(port, () => console.log(`vie dashboard: http://localhost:${port}`));

// Each journey is a metro line, each step a station. A step shared by several
// journeys (same S- id) is drawn as an interchange.
const PAGE = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="color-scheme" content="light dark"><title>vie</title>
<style>
:root{color-scheme:light dark;--bg:#f6f5f1;--card:#fff;--zone0:#fbfaf6;--zone1:#f1f4f8;--fg:#1c1c1c;--muted:#c9c6bd;--soft:#6b6860;
  --ok:#1a9e55;--ko:#e3262d;--blocked:#7d4bc2;--run:#2f7de1;--cosm:#f0a500;
  @media (prefers-color-scheme:dark){--bg:#15161a;--card:#1f2026;--fg:#eceae4;--muted:#4a4b52;--soft:#9c9a93;--zone0:#1f2026;--zone1:#1a1e25}}
*{box-sizing:border-box}
body{margin:0;padding:1.5rem 2rem 3rem;font:14px/1.4 system-ui,sans-serif;background:var(--bg);color:var(--fg)}
header{display:flex;flex-wrap:wrap;align-items:center;gap:.6rem 1rem;margin-bottom:1rem}
h1{font-size:1.25rem;margin:0;display:flex;align-items:center;gap:.5rem}
.live{width:.7rem;height:.7rem;border-radius:50%;background:var(--ko)}
.is-done .live{background:var(--muted)}
.pill{display:inline-block;padding:.2rem .65rem;border-radius:999px;font-size:12px;font-weight:600;background:var(--card);border:1px solid var(--muted)}
.pill b{font-size:14px}
.pill.ok{border-color:var(--ok);color:var(--ok)}.pill.ko{border-color:var(--ko);color:var(--ko)}
.pill.blocked{border-color:var(--blocked);color:var(--blocked)}.pill.running{border-color:var(--run);color:var(--run)}
.pill.ok-findings{border-color:var(--cosm);color:var(--cosm)}
button{font:inherit;font-size:12px;padding:.25rem .7rem;border-radius:6px;border:1px solid var(--muted);background:var(--card);color:var(--fg);cursor:pointer}
.tools{margin-left:auto;display:flex;gap:.4rem}
h2{font-size:.8rem;text-transform:uppercase;letter-spacing:.08em;color:var(--soft);margin:1.8rem 0 .5rem}
.journey{background:var(--card);border-radius:12px;padding:.9rem 1.2rem 1rem;margin:.6rem 0;box-shadow:0 1px 2px #0002}
.head{display:flex;align-items:center;gap:.7rem}
.num{flex:none;width:2.1rem;height:2.1rem;border-radius:50%;display:grid;place-items:center;font-weight:800;background:var(--c);color:var(--ink)}
.title{font-weight:600}.sub{color:var(--soft);font-size:12px}
.head .pill{margin-left:auto}
.note{font-size:12px;color:var(--soft);margin:.4rem 0 0 2.8rem}
.line{display:flex;padding:1.6rem .5rem 0;overflow-x:auto}
.st{flex:1;min-width:5.5rem;position:relative;display:flex;flex-direction:column;align-items:center}
.st:before{content:"";position:absolute;top:8px;right:50%;width:100%;height:6px;background:var(--c)}
.st:first-child:before{display:none}
.st.pending:before,.st.running:before{background:var(--muted)}
.dot{position:relative;z-index:1;width:22px;height:22px;border-radius:50%;border:4px solid var(--c);background:var(--card);
  display:grid;place-items:center;font-size:11px;font-weight:800;color:#fff}
.inter .dot{width:34px;border-radius:11px;border-color:var(--fg)}
.st.pending .dot{border-color:var(--muted)}
.st.ok .dot{background:var(--c)}
.st.ko .dot{background:var(--ko);border-color:var(--ko)}
.st.blocked .dot{background:var(--blocked);border-color:var(--blocked)}
.st.running .dot{border-color:var(--run)}
.st.running .dot:after{content:"";position:absolute;inset:-4px;border-radius:inherit;border:3px solid var(--run)}
.lbl{margin-top:.45rem;font-size:11.5px;text-align:center;max-width:7.5rem;color:var(--soft)}
.st.running .lbl{color:var(--run);font-weight:700}
.st.ko .lbl{color:var(--ko);font-weight:600}
.fs{position:absolute;bottom:100%;display:flex;gap:2px;margin-bottom:3px}
.f{font-size:10px;font-weight:700;padding:0 4px;border-radius:4px;color:#fff;background:var(--ko)}
.f.cosmetic{background:var(--cosm);color:#1c1c1c}
.f.flaky{background:none;color:var(--soft);outline:1px dashed var(--soft)}
.compact .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(40rem,1fr));column-gap:.6rem}
.compact h2{margin:.9rem 0 .25rem}
.compact .journey{display:flex;align-items:center;gap:1rem;padding:.3rem .8rem;margin:.2rem 0;border-radius:8px}
.compact .head{flex:none;width:24rem;gap:.5rem}
.compact .head>div{min-width:0}
.compact .num{width:1.5rem;height:1.5rem;font-size:11px}
.compact .title{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13px}
.compact .sub,.compact .note,.compact .lbl{display:none}
.compact .head .pill{font-size:11px;padding:.05rem .5rem}
.compact .line{flex:1;padding:.6rem 0 .2rem}
.compact .st{flex:0 0 3rem;min-width:0}
.compact .st:before{top:4px;height:4px}
.compact .dot{width:12px;height:12px;border-width:3px;font-size:0}
.compact .inter .dot{width:20px;border-radius:6px}
.compact .line .f{font-size:0;width:8px;height:8px;padding:0;border-radius:50%}
#map{display:none;overflow-x:auto;background:var(--card);border-radius:12px;box-shadow:0 1px 2px #0002;margin:.4rem 0 1rem}
.map #map{display:block}
#map svg{display:block;max-width:100%;height:auto}
#map text{font:11px system-ui,sans-serif;fill:var(--soft)}
#map .corridor{fill:var(--fg);opacity:.85}
#map .ilbl{font-weight:700;fill:var(--fg)}
#map .zone{font-size:10px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;fill:var(--soft)}
#map .glyph{fill:#fff;font-weight:800;font-size:10px}
#map .badge text{font-weight:800;font-size:12px}
.seg{fill:none;stroke-width:7;stroke-linecap:round;stroke-linejoin:round}
.seg.todo{opacity:.3}
#map text{paint-order:stroke;stroke:var(--card);stroke-width:4px;stroke-linejoin:round}
#map .badge text,#map .glyph{stroke:none}
.pulse{fill:none;stroke:var(--run);stroke-width:3;transform-box:fill-box;transform-origin:center}
.views{display:flex}
.views button{border-radius:0;margin-left:-1px}
.views button:first-child{border-radius:6px 0 0 6px}
.views button:last-child{border-radius:0 6px 6px 0}
.views button[aria-pressed=true]{background:var(--fg);color:var(--bg)}
@media (prefers-reduced-motion:no-preference){
  .pulse{animation:ping 1.2s ease-out infinite}
  .badge.running{animation:blink 1.2s ease-in-out infinite}
}
.setup-strip{display:flex;flex-wrap:wrap;align-items:center;gap:.4rem;padding:.7rem 1rem .2rem;font-size:12px;color:var(--soft)}
.setup-strip b{text-transform:uppercase;letter-spacing:.08em;font-size:10px;margin-right:.3rem}
.st.setup .dot{width:14px;height:14px;border-width:3px;margin-top:4px}
.st.setup .lbl{font-style:italic}
.st.after-setup:before{background:repeating-linear-gradient(90deg,var(--muted) 0 5px,transparent 5px 9px)!important}
.legend{margin-top:2rem;font-size:12px;color:var(--soft);display:flex;flex-wrap:wrap;gap:1.2rem}
@media (prefers-reduced-motion:no-preference){
  .is-live .live,.journey.running .num,.st.running .dot{animation:blink 1.2s ease-in-out infinite}
  .st.running .dot:after{animation:ping 1.2s ease-out infinite}
}
.paused *{animation-play-state:paused!important}
@keyframes blink{50%{opacity:.35}}
@keyframes ping{from{transform:scale(1);opacity:.9}to{transform:scale(2.1);opacity:0}}
</style></head><body>
<header><h1><span class="live"></span><span id="t">vie — waiting for run.json…</span></h1><span id="c"></span>
<span class="tools"><span class="views"><button type="button" data-v="map">Map</button><button type="button" data-v="lines">Lines</button><button type="button" data-v="compact">Compact</button></span>
<button id="p" type="button">Pause animations</button></span></header>
<div id="map"></div>
<main id="d"></main>
<div class="legend"><span>● station: a step</span><span>⬭ interchange: a step shared by several journeys</span><span>▪ setup (log in…), played before the journey</span>
<span><span class="f">A-1</span> business finding</span><span><span class="f cosmetic">A-2</span> cosmetic</span><span><span class="f flaky">A-3</span> flaky</span></div>
<script>
const PALETTE = ['#FFCD00','#003CA6','#CF009E','#FF7E2E','#6ECA97','#837902','#FA9ABA','#6EC4E8','#B6BD00','#C9910D','#007852','#62259D','#704B1C','#E19BDF'];
const ink = h => { const n = parseInt(h.slice(1), 16); return ((n >> 16) * 299 + (n >> 8 & 255) * 587 + (n & 255) * 114) / 1000 > 150 ? '#1c1c1c' : '#fff'; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => '&#' + ch.charCodeAt(0) + ';');
const stepId = s => (String(s.label).match(/^S-[0-9]+/) || [])[0];
const num = j => String(j.id).replace(/^J-0*/, '');
const GLYPH = { ko: '✕', blocked: '!' };
const worst = sts => ['ko', 'blocked', 'running', 'pending', 'ok'].find(x => sts.includes(x)) ?? 'ok';
// Setup (log in…) is drawn apart from the map. Runs written before setup existed: a step that
// opens at least 75% of the journeys is treated as setup.
function withSetup(js) {
  const first = {};
  js.forEach(j => { const id = j.steps?.[0] && stepId(j.steps[0]); if (id) first[id] = (first[id] ?? 0) + 1; });
  const auto = Object.keys(first).find(id => js.length >= 3 && first[id] >= Math.ceil(js.length * 0.75));
  return js.map(j => {
    const steps = j.steps ?? [], moved = auto && steps[0] && stepId(steps[0]) === auto;
    return { ...j, setup: [...(j.setup ?? []), ...(moved ? [steps[0]] : [])], steps: moved ? steps.slice(1) : steps };
  });
}
function setupStrip(js) {
  const by = new Map();
  js.forEach(j => j.setup.forEach(s => { const k = stepId(s) || s.label; if (!by.has(k)) by.set(k, { label: s.label, sts: [] }); by.get(k).sts.push(s.status); }));
  if (!by.size) return '';
  const ICON = { ok: '✔', ko: '✕', blocked: '!', running: '●', pending: '○' };
  return '<div class="setup-strip"><b>Setup</b>' + [...by.values()].map(x => '<span class="pill ' + worst(x.sts) + '">' + esc(x.label) + ' ' +
    ['ok', 'running', 'pending', 'ko', 'blocked'].filter(st => x.sts.includes(st)).map(st => ICON[st] + ' ' + x.sts.filter(y => y === st).length).join(' · ') + '</span>').join('') + '</div>';
}
const STATUS_COLOR = { ok: 'var(--ok)', 'ok-findings': 'var(--cosm)', ko: 'var(--ko)', blocked: 'var(--blocked)', running: 'var(--run)' };
const FIND_COLOR = { business: 'var(--ko)', cosmetic: 'var(--cosm)' };

let lastData = null;
const rerender = () => lastData && render(lastData);
addEventListener('resize', rerender);
const btn = document.getElementById('p');
btn.onclick = () => { const on = document.documentElement.classList.toggle('paused'); btn.textContent = on ? 'Resume animations' : 'Pause animations'; };
const viewBtns = [...document.querySelectorAll('[data-v]')];
const setView = v => {
  const h = document.documentElement.classList;
  h.toggle('compact', v !== 'lines'); h.toggle('map', v === 'map');
  viewBtns.forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));
  localStorage.vieView = v;
  rerender();
};
viewBtns.forEach(b => b.onclick = () => setView(b.dataset.v));
setView(localStorage.vieView || 'map');

// Metro map: one row per journey. A step shared by several journeys (same S- id) sits in the
// same column on every row that uses it, and a vertical interchange bar joins those stations.
function renderMap(js, colorOf, F) {
  const DY = 56, PX = 200, PY = 64;
  const nodes = new Map();
  const seqs = js.map((j, row) => { const seen = new Set(); return (j.steps ?? []).map((s, i) => {
    let k = stepId(s) || j.id + '#' + i;
    if (seen.has(k)) k = j.id + '#' + i; // a step revisited by the same journey gets its own station
    seen.add(k);
    if (!nodes.has(k)) nodes.set(k, { k, label: s.label, uses: [], x: 0 });
    nodes.get(k).uses.push({ j, row, s });
    return k;
  }); });
  // Columns = longest path. Journeys may order shared steps differently, which makes cycles:
  // drop the edges that close a cycle (DFS back edges), then lay out the remaining DAG.
  const out = new Map();
  seqs.forEach(seq => seq.forEach((k, i) => { if (i) { if (!out.has(seq[i - 1])) out.set(seq[i - 1], new Set()); out.get(seq[i - 1]).add(k); } }));
  const state = new Map(), order = [];
  const visit = k => {
    state.set(k, 1);
    for (const m of out.get(k) ?? []) { if (state.get(m) === 1) out.get(k).delete(m); else if (!state.has(m)) visit(m); }
    state.set(k, 2); order.push(k);
  };
  nodes.forEach((n, k) => { if (!state.has(k)) visit(k); });
  for (const k of order.reverse()) for (const m of out.get(k) ?? []) nodes.get(m).x = Math.max(nodes.get(m).x, nodes.get(k).x + 1);

  let maxX = 0;
  nodes.forEach(n => { maxX = Math.max(maxX, n.x); });
  // Fit columns to the available width; the SVG also scales down if it still overflows.
  const DX = Math.max(90, Math.min(200, ((document.getElementById('map').clientWidth || 1100) - PX - 120) / Math.max(maxX, 1)));
  const W = PX + maxX * DX + 100, H = PY + Math.max(js.length - 1, 0) * DY + 44;
  const X = n => PX + n.x * DX, Y = row => PY + row * DY;

  // One background zone per domain, like districts on a city map.
  const doms = [];
  js.forEach((j, i) => { const d = j.domain ?? '—', last = doms[doms.length - 1]; if (last && last.d === d) last.to = i; else doms.push({ d, from: i, to: i }); });
  const zones = doms.map((z, i) => { const y = i ? Y(z.from) - DY / 2 : 0, h = (i === doms.length - 1 ? H : Y(z.to) + DY / 2) - y;
    return '<rect x="0" y="' + y + '" width="' + W + '" height="' + h + '" fill="var(--zone' + (i % 2) + ')"/><text class="zone" x="16" y="' + (y + 18) + '">' + esc(z.d) + '</text>'; }).join('');

  let segs = '', badges = '', inter = '', stations = '';
  js.forEach((j, row) => {
    const seq = seqs[row], c = colorOf[j.id], y = Y(row), x0 = PX - 70;
    if (!seq.length) return;
    const xs = seq.map(k => X(nodes.get(k))), steps = j.steps;
    let done = 0;
    while (done < steps.length && steps[done].status !== 'pending' && steps[done].status !== 'running') done++;
    const poly = (cls, list) => list.length > 1 ? '<polyline class="seg ' + cls + '" stroke="' + c + '" points="' + list.map(x => x + ',' + y).join(' ') + '"/>' : '';
    segs += poly('todo', [x0, ...xs]) + poly('', [x0, ...xs.slice(0, done)]);
    if (j.setup.length) { const g = worst(j.setup.map(s => s.status)), gc = STATUS_COLOR[g] ?? 'var(--muted)';
      badges += '<rect x="' + (x0 + 24) + '" y="' + (y - 6) + '" width="12" height="12" rx="2" fill="' + (g === 'pending' ? 'var(--card)' : gc) + '" stroke="' + gc + '" stroke-width="2"><title>' + esc('Setup: ' + j.setup.map(s => s.label + ' — ' + s.status).join(', ')) + '</title></rect>'; }
    badges += '<g class="badge ' + esc(j.status) + '"><title>' + esc(j.id + ' · ' + j.title + ' — ' + j.status + (j.verdict ? ' — ' + j.verdict : '') + (j.maintenance ? ' — ⚠ ' + j.maintenance : '')) + '</title>' +
      (STATUS_COLOR[j.status] ? '<circle cx="' + x0 + '" cy="' + y + '" r="17" fill="none" stroke="' + STATUS_COLOR[j.status] + '" stroke-width="3"/>' : '') +
      '<circle cx="' + x0 + '" cy="' + y + '" r="13" fill="' + c + '"/>' +
      '<text x="' + x0 + '" y="' + (y + 4) + '" text-anchor="middle" style="fill:' + ink(c) + '">' + esc(num(j)) + '</text></g>';
  });

  nodes.forEach(n => {
    const x = X(n), shared = n.uses.length > 1, rows = n.uses.map(u => u.row);
    const top = Y(Math.min(...rows)), bot = Y(Math.max(...rows));
    if (shared) inter += '<rect class="corridor" x="' + (x - 3) + '" y="' + top + '" width="6" height="' + (bot - top) + '" rx="3"><title>' + esc(n.label + ' — shared by ' + n.uses.map(u => u.j.id).join(', ')) + '</title></rect>';
    n.uses.forEach(u => {
      const y = Y(u.row), st = u.s.status, c = colorOf[u.j.id];
      const fill = st === 'ko' ? 'var(--ko)' : st === 'blocked' ? 'var(--blocked)' : st === 'ok' && !shared ? c : 'var(--card)';
      const stroke = st === 'ko' ? 'var(--ko)' : st === 'blocked' ? 'var(--blocked)' : st === 'running' ? 'var(--run)' : st === 'pending' ? 'var(--muted)' : shared ? 'var(--fg)' : c;
      const w = shared ? 22 : 16;
      const shape = cls => '<rect class="' + cls + '" x="' + (x - w / 2) + '" y="' + (y - 8) + '" width="' + w + '" height="16" rx="8"';
      const ids = u.s.findings ?? [];
      stations += '<g><title>' + esc(u.j.id + ' · ' + n.label + ' — ' + st + (shared ? ' — shared by ' + n.uses.map(v => v.j.id).join(', ') : '')) + '</title>' +
        shape('') + ' fill="' + fill + '" stroke="' + stroke + '" stroke-width="3.5"/>' +
        (st === 'running' ? shape('pulse') + '/>' : '') +
        (GLYPH[st] ? '<text class="glyph" x="' + x + '" y="' + (y + 3.5) + '" text-anchor="middle">' + GLYPH[st] + '</text>' : '') +
        ids.map((id, i) => { const f = F[id] ?? {}, fx = x + (i - (ids.length - 1) / 2) * 10, flaky = f.state === 'flaky';
          return '<circle cx="' + fx + '" cy="' + (y - 15) + '" r="4" fill="' + (flaky ? 'none' : FIND_COLOR[f.category] ?? 'var(--soft)') + '"' +
            (flaky ? ' stroke="var(--soft)" stroke-dasharray="2 2"' : '') + '><title>' + esc([id, f.category, f.severity, f.state, f.symptom].filter(Boolean).join(' · ')) + '</title></circle>'; }).join('') +
        '</g>';
    });
    // Label once: under a single station, above the top of an interchange.
    const max = Math.max(8, Math.floor((DX - 10) / 6.3)), ly = shared ? top - 22 : bot + 22, short = n.label.length > max ? n.label.slice(0, max - 1) + '…' : n.label;
    const running = n.uses.some(u => u.s.status === 'running');
    stations += '<text x="' + x + '" y="' + ly + '" text-anchor="middle"' + (shared ? ' class="ilbl"' : '') + (running ? ' style="fill:var(--run);font-weight:700"' : '') + '>' + esc(short) + '</text>';
  });
  return '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">' + zones + inter + segs + stations + badges + '</svg>';
}

new EventSource('/events').onmessage = e => { lastData = e.data; render(e.data); };

function render(data) {
  const r = JSON.parse(data), js = withSetup(r.journeys ?? []), fs = r.findings ?? [];
  const F = Object.fromEntries(fs.map(f => [f.id, f]));
  const colorOf = Object.fromEntries(js.map((j, i) => [j.id, PALETTE[i % PALETTE.length]]));
  const lines = {};
  js.forEach(j => (j.steps ?? []).forEach(s => { const id = stepId(s); if (id) (lines[id] ??= new Set()).add(j.id); }));
  document.body.className = r.status === 'done' ? 'is-done' : 'is-live';
  document.getElementById('t').textContent = 'vie — run ' + (r.run ?? '') + (r.status === 'done' ? ' (done)' : ' (live)');
  const count = s => js.filter(j => j.status === s).length;
  const open = c => fs.filter(f => f.category === c && f.state !== 'flaky').length;
  document.getElementById('c').innerHTML =
    ['running','ok','ok-findings','ko','blocked','pending'].map(s => '<span class="pill ' + s + '"><b>' + count(s) + '</b> ' + s + '</span>').join(' ') +
    ' <span class="pill ko"><b>' + open('business') + '</b> business</span> <span class="pill ok-findings"><b>' + open('cosmetic') + '</b> cosmetic</span>';

  // Map follows domain order, so journeys of a domain sit on neighbouring rows.
  const byDomain = {};
  js.forEach(j => (byDomain[j.domain ?? '—'] ??= []).push(j));
  document.getElementById('map').innerHTML = setupStrip(js) + renderMap(Object.values(byDomain).flat(), colorOf, F);
  document.getElementById('d').innerHTML = Object.entries(byDomain).map(([dom, list]) => '<h2>' + esc(dom) + '</h2><div class="grid">' + list.map(j => { const c = colorOf[j.id]; return (
    '<section class="journey ' + esc(j.status) + '" style="--c:' + c + ';--ink:' + ink(c) + '" title="' + esc([j.verdict, j.maintenance && '⚠ ' + j.maintenance].filter(Boolean).join(' — ')) + '">' +
      '<div class="head"><span class="num">' + esc(num(j)) + '</span><div><div class="title">' + esc(j.id) + ' · ' + esc(j.title) + '</div>' +
      '<div class="sub">' + esc(j.persona) + (j.kind ? ' · ' + esc(j.kind) : '') + '</div></div>' +
      '<span class="pill ' + esc(j.status) + '">' + esc(j.status) + '</span></div>' +
      (j.verdict ? '<div class="note">' + esc(j.verdict) + '</div>' : '') +
      (j.maintenance ? '<div class="note">⚠ ' + esc(j.maintenance) + '</div>' : '') +
      '<div class="line">' + [...j.setup.map(s => ({ ...s, setup: true })), ...j.steps].map((s, i, all) => {
        const id = stepId(s), others = !s.setup && id && lines[id] ? [...lines[id]].filter(x => x !== j.id) : [];
        const tags = (s.findings ?? []).map(fid => { const f = F[fid] ?? {};
          return '<span class="f ' + esc(f.category) + (f.state === 'flaky' ? ' flaky' : '') + '" title="' + esc([f.category, f.severity, f.state, f.symptom].filter(Boolean).join(' · ')) + '">' + esc(fid) + '</span>'; }).join('');
        return '<div class="st ' + esc(s.status) + (others.length ? ' inter' : '') + (s.setup ? ' setup' : '') + (!s.setup && i && all[i - 1].setup ? ' after-setup' : '') + '" title="' + esc(s.label + (others.length ? ' — interchange with ' + others.join(', ') : '')) + '">' +
          (tags ? '<div class="fs">' + tags + '</div>' : '') +
          '<span class="dot">' + (GLYPH[s.status] ?? '') + '</span><span class="lbl">' + esc(s.label) + '</span></div>';
      }).join('') + '</div></section>'); }).join('') + '</div>').join('');
}
</script></body></html>`;
