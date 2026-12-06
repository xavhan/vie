// Real-time dashboard for vie runs. Usage: node dashboard.mjs <vie/runs | vie/runs/<run>/run.json> [port]
// No dependencies. Each run folder holds run.json plus per-journey files (J-007.json); the server
// merges them and pushes each new version to browsers (SSE). It serves every run of the folder:
// the page follows the newest one and can show any earlier run and the history across runs.
import { createServer } from 'node:http';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

const arg = process.argv[2];
const port = Number(process.argv[3] ?? 4747);
if (!arg) { console.error('usage: node dashboard.mjs <vie/runs | run.json> [port]'); process.exit(1); }
const runsDir = arg.endsWith('.json') ? dirname(dirname(arg)) : arg;
const json = p => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
const runNames = () => { try { return readdirSync(runsDir).filter(d => existsSync(join(runsDir, d, 'run.json'))).sort(); } catch { return []; } };

// A journey file overrides its entry in run.json; its `observed` findings join run.findings.
function readRun(name) {
  const dir = join(runsDir, basename(name)), run = json(join(dir, 'run.json'));
  if (!run) return null;
  const files = readdirSync(dir).filter(f => /^J-\d+\.json$/.test(f)).map(f => json(join(dir, f))).filter(Boolean);
  const byId = Object.fromEntries(files.map(j => [j.id, j]));
  run.journeys = (run.journeys ?? []).map(j => ({ ...j, ...byId[j.id] }));
  const findings = new Map((run.findings ?? []).map(f => [f.id, f]));
  for (const j of files) for (const f of j.observed ?? []) if (!findings.has(f.id)) findings.set(f.id, f);
  run.findings = [...findings.values()];
  run.run ??= name;
  return run;
}

// Summary of every run, oldest first: enough for the run strip and the history grid.
const summaries = () => runNames().map(name => { const r = readRun(name);
  return r && { run: name, status: r.status, journeys: r.journeys.map(({ id, title, domain, status, verdict }) => ({ id, title, domain, status, verdict })),
    findings: r.findings.filter(f => f.state !== 'flaky').map(({ id, category }) => ({ id, category })) }; }).filter(Boolean);

const clients = new Map(); // response → { run, last }
const push = (res, data) => res.write(`data: ${data}\n\n`);
// ponytail: 500 ms polling, fine for steps lasting seconds
setInterval(() => {
  const cache = {};
  for (const [res, c] of clients) {
    const d = cache[c.run] ??= JSON.stringify(readRun(c.run));
    if (d !== 'null' && d !== c.last) { c.last = d; push(res, d); }
  }
}, 500);

createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/events') {
    const run = url.searchParams.get('run') || runNames().at(-1);
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    const first = JSON.stringify(readRun(run));
    clients.set(res, { run, last: first });
    if (first !== 'null') push(res, first);
    req.on('close', () => clients.delete(res));
    return;
  }
  if (url.pathname === '/runs') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(summaries()));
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
  @media (prefers-color-scheme:dark){--bg:#15161a;--card:#1f2026;--fg:#eceae4;--muted:#4a4b52;--soft:#9c9a93;--ok:#2fa86a;--cosm:#cc8a00;--zone0:#1f2026;--zone1:#1a1e25}}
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
.runs{display:flex;gap:.35rem;align-items:stretch;overflow-x:auto;padding:0 0 .6rem;font-size:11px;color:var(--soft)}
.runs>b{align-self:center;text-transform:uppercase;letter-spacing:.08em;font-size:10px;margin-right:.3rem}
.run{flex:none;display:flex;flex-direction:column;gap:4px;min-width:6.5rem;padding:.3rem .55rem;border-radius:8px;text-align:left}
.run[aria-pressed=true]{border-color:var(--fg);box-shadow:0 0 0 1px var(--fg)}
.run .bar{display:flex;height:5px;border-radius:3px;overflow:hidden;background:var(--muted)}
.run .bar i{display:block}
.lv{color:var(--ko)}
.chart{margin:0 0 1.2rem}
.chart figcaption{display:flex;flex-wrap:wrap;align-items:center;gap:.4rem 1.2rem;font-size:12px;margin-bottom:.3rem}
.chart .lg{display:flex;flex-wrap:wrap;gap:.9rem;color:var(--soft)}
.chart .sw{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:.35rem;vertical-align:-1px}
.chart svg{display:block;max-width:100%;height:auto}
.chart text{font:11px system-ui,sans-serif;fill:var(--soft)}
.chart .cap{fill:var(--fg);font-weight:700;font-size:12px}
.chart .grid{stroke:var(--muted);stroke-opacity:.5;stroke-width:1}
.chart .hit{fill:transparent;cursor:pointer}.chart .hit:hover{fill:var(--fg);fill-opacity:.05}
.sg.ok,.sw.ok{fill:var(--ok);background:var(--ok)}.sg.ok-findings,.sw.ok-findings{fill:var(--cosm);background:var(--cosm)}
.sg.ko,.sw.ko{fill:var(--ko);background:var(--ko)}.sg.blocked,.sw.blocked{fill:var(--blocked);background:var(--blocked)}
.sg.unplayed,.sw.unplayed{fill:var(--muted);background:var(--muted)}
#history{display:none;overflow:auto;background:var(--card);border-radius:12px;box-shadow:0 1px 2px #0002;padding:1rem 1.2rem;margin:.4rem 0 1rem}
.history #history{display:block}.history #d{display:none}
#history table{border-collapse:separate;border-spacing:5px 3px;font-size:12px}
#history th{font-weight:500;color:var(--soft);white-space:nowrap}
#history thead th{font-size:10px;line-height:1.25;cursor:pointer}
#history thead th.cur{color:var(--fg);font-weight:700}
#history tbody th{text-align:left;max-width:24rem;overflow:hidden;text-overflow:ellipsis;color:var(--fg)}
#history tbody th small{color:var(--soft)}
#history tfoot th{text-align:left}
#history tfoot td{text-align:center;font-weight:700}
.cell{display:block;width:24px;height:16px;border-radius:4px;background:var(--muted)}
.cell.ok{background:var(--ok)}.cell.ok-findings{background:var(--cosm)}.cell.ko{background:var(--ko)}
.cell.blocked{background:var(--blocked)}.cell.running{background:var(--run)}
.cell.none{background:none;border:1px dashed var(--muted)}
.cell.changed{outline:2px solid var(--fg);outline-offset:1px}
#map{display:none;overflow-x:auto;background:var(--card);border-radius:12px;box-shadow:0 1px 2px #0002;margin:.4rem 0 1rem}
.map #map{display:block}
#map svg{display:block;max-width:100%;height:auto}
#map text{font:11px system-ui,sans-serif;fill:var(--soft)}
#map .link{fill:var(--card);stroke:var(--fg);stroke-width:2.5}
#map .ilbl{font-weight:700;fill:var(--fg)}
#map .run{fill:var(--run);font-weight:700}
#map .stn,#map .badge,#map [data-tip]{cursor:help;outline:none}
#map .stn:hover circle[fill=transparent],#map .stn:focus circle[fill=transparent]{fill:var(--fg);fill-opacity:.08}
#tip{position:fixed;z-index:10;display:none;pointer-events:none;max-width:24rem;background:var(--card);color:var(--fg);border:1px solid var(--muted);border-radius:10px;padding:.6rem .8rem;font-size:12px;line-height:1.45;box-shadow:0 6px 24px #0003}
#tip .tj{color:var(--soft);margin:.1rem 0 .35rem}#tip p{margin:.4rem 0 0}#tip .te{color:var(--soft)}#tip ul{margin:.4rem 0 0;padding-left:1rem}
#tip .tf{font-weight:700;padding:0 4px;border-radius:4px;color:#fff;background:var(--soft)}#tip .tf.business{background:var(--ko)}#tip .tf.cosmetic{background:var(--cosm);color:#1c1c1c}
#map .zone{font-size:10px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;fill:var(--soft)}
#map .glyph{fill:#fff;font-weight:800;font-size:10px}
#map .badge text{font-weight:800;font-size:12px}
.seg{fill:none;stroke-width:8;stroke-linecap:round;stroke-linejoin:round}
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
<span class="tools"><span class="views"><button type="button" data-v="map">Map</button><button type="button" data-v="lines">Lines</button><button type="button" data-v="compact">Compact</button><button type="button" data-v="history">History</button></span>
<button id="p" type="button">Pause animations</button></span></header>
<nav id="runs" class="runs" aria-label="Runs"></nav>
<div id="history"></div>
<div id="map"></div><div id="tip" role="tooltip"></div>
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

const tip = document.getElementById('tip');
const showTip = el => { const t = el && el.closest && el.closest('[data-tip]'); if (!t) { tip.style.display = 'none'; return null; } tip.innerHTML = t.dataset.tip; tip.style.display = 'block'; return t; };
const placeTip = (cx, cy) => { tip.style.left = Math.max(8, Math.min(cx + 14, innerWidth - tip.offsetWidth - 8)) + 'px'; tip.style.top = (cy + 18 + tip.offsetHeight > innerHeight ? cy - tip.offsetHeight - 12 : cy + 18) + 'px'; };
document.addEventListener('mouseover', e => showTip(e.target));
document.addEventListener('mousemove', e => { if (tip.style.display === 'block') placeTip(e.clientX, e.clientY); });
document.addEventListener('focusin', e => { const t = showTip(e.target); if (t) { const r = t.getBoundingClientRect(); placeTip(r.right, r.bottom); } });
document.addEventListener('focusout', () => { tip.style.display = 'none'; });
let lastData = null;
const rerender = () => lastData && render(lastData);
addEventListener('resize', rerender);
const btn = document.getElementById('p');
btn.onclick = () => { const on = document.documentElement.classList.toggle('paused'); btn.textContent = on ? 'Resume animations' : 'Pause animations'; };
const viewBtns = [...document.querySelectorAll('[data-v]')];
const setView = v => {
  const h = document.documentElement.classList;
  h.toggle('compact', v !== 'lines'); h.toggle('map', v === 'map'); h.toggle('history', v === 'history');
  if (v === 'history') setTimeout(drawHistory);
  viewBtns.forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));
  localStorage.vieView = v;
  rerender();
};
viewBtns.forEach(b => b.onclick = () => setView(b.dataset.v));
setView(new URLSearchParams(location.search).get('view') || localStorage.vieView || 'map');

// Tooltip content (HTML, values escaped) for a station and for a journey.
function stepTip(j, s, F, shared) {
  const fs = (s.findings ?? []).map(id => { const f = F[id] ?? {};
    return '<li><span class="tf ' + esc(f.category) + '">' + esc(id) + '</span> ' + esc([f.category, f.severity, f.state].filter(Boolean).join(' · ')) + (f.symptom ? '<br>' + esc(f.symptom) : '') + '</li>'; }).join('');
  return '<b>' + esc(s.label) + '</b>' + (s.setup ? ' <i>(setup)</i>' : '') +
    '<div class="tj">' + esc(j.id + ' · ' + j.title) + '</div>' +
    '<span class="pill ' + esc(s.status) + '">' + esc(s.status) + '</span>' +
    (s.note ? '<p>' + esc(s.note) + '</p>' : '') +
    (s.evidence ? '<p class="te">📎 ' + esc(s.evidence) + '</p>' : '') +
    (fs ? '<ul>' + fs + '</ul>' : '') +
    (shared.length ? '<p class="te">⇄ shared with ' + esc(shared.join(', ')) + '</p>' : '');
}
function journeyTip(j) {
  return '<b>' + esc(j.id + ' · ' + j.title) + '</b><div class="tj">' + esc([j.persona, j.kind, j.domain].filter(Boolean).join(' · ')) + '</div>' +
    '<span class="pill ' + esc(j.status) + '">' + esc(j.status) + '</span>' +
    (j.verdict ? '<p>' + esc(j.verdict) + '</p>' : '') +
    ((j.clauses ?? []).length ? '<ul>' + j.clauses.map(c => '<li>' + (c.met ? '✔' : '✘') + ' ' + esc(c.rule) + (c.evidence ? ' — ' + esc(c.evidence) : '') + '</li>').join('') + '</ul>' : '') +
    (j.maintenance ? '<p>⚠ ' + esc(j.maintenance) + '</p>' : '') +
    (j.setup?.length ? '<p class="te">Setup: ' + esc(j.setup.map(s => s.label + ' ' + s.status).join(', ')) + '</p>' : '');
}

// Metro map: one row per journey. A step shared by several journeys (same S- id) sits in the
// same column on every row that uses it: an interchange, white circles joined by a connector.
// Ordinary stations are ticks in the line colour.
function renderMap(js, colorOf, F, availH) {
  // Rows tighten to fit the window height; when dense, only interchanges keep a written label
  // (every station still has its tooltip).
  const PX = 200, PY = 56, DY = Math.max(34, Math.min(78, (availH - PY - 40) / Math.max(js.length - 1, 1))), dense = DY < 60, BR = Math.min(14, DY / 2 - 5);
  const nodes = new Map();
  const seqs = js.map((j, row) => { const seen = new Set(); return (j.steps ?? []).map((s, i) => {
    let k = stepId(s) || j.id + '#' + i;
    if (seen.has(k)) k = j.id + '#' + i; // a step revisited by the same journey gets its own station
    seen.add(k);
    if (!nodes.has(k)) nodes.set(k, { k, label: s.label, uses: [], x: 0 });
    nodes.get(k).uses.push({ j, row, s, i });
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
  const W = PX + maxX * DX + 110, H = PY + Math.max(js.length - 1, 0) * DY + 50;
  const X = n => PX + n.x * DX, Y = row => PY + row * DY;

  // One background zone per domain, like districts on a city map.
  const doms = [];
  js.forEach((j, i) => { const d = j.domain ?? '—', last = doms[doms.length - 1]; if (last && last.d === d) last.to = i; else doms.push({ d, from: i, to: i }); });
  const zones = doms.map((z, i) => { const y = i ? Y(z.from) - DY / 2 : 0, h = (i === doms.length - 1 ? H : Y(z.to) + DY / 2) - y;
    return '<rect x="0" y="' + y + '" width="' + W + '" height="' + h + '" fill="var(--zone' + (i % 2) + ')"/><text class="zone" x="16" y="' + (y + 18) + '">' + esc(z.d) + '</text>'; }).join('');

  let segs = '', badges = '', links = '', stations = '', labels = '';
  js.forEach((j, row) => {
    const seq = seqs[row], c = colorOf[j.id], y = Y(row), x0 = PX - 70;
    if (!seq.length) return;
    const xs = seq.map(k => X(nodes.get(k))), steps = j.steps;
    let done = 0;
    while (done < steps.length && steps[done].status !== 'pending' && steps[done].status !== 'running') done++;
    const poly = (cls, list) => list.length > 1 ? '<polyline class="seg ' + cls + '" stroke="' + c + '" points="' + list.map(x => x + ',' + y).join(' ') + '"/>' : '';
    const end = xs[xs.length - 1];
    segs += poly('todo', [x0, ...xs]) + poly('', [x0, ...xs.slice(0, done)]) +
      // terminus: a bar across the end of the line
      '<rect x="' + (end - 3) + '" y="' + (y - 11) + '" width="6" height="22" rx="2" fill="' + c + '"' + (done < steps.length ? ' opacity=".35"' : '') + '/>';
    if (j.setup.length) { const g = worst(j.setup.map(s => s.status)), gc = STATUS_COLOR[g] ?? 'var(--muted)';
      badges += '<rect data-tip="' + esc('<b>Setup</b>' + j.setup.map(s => '<div>' + esc(s.label) + ' — ' + esc(s.status) + '</div>').join('')) + '" x="' + (x0 + 24) + '" y="' + (y - 6) + '" width="12" height="12" rx="2" fill="' + (g === 'pending' ? 'var(--card)' : gc) + '" stroke="' + gc + '" stroke-width="2"/>'; }
    badges += '<g class="badge ' + esc(j.status) + '" tabindex="0" data-tip="' + esc(journeyTip(j)) + '">' +
      (STATUS_COLOR[j.status] ? '<circle cx="' + x0 + '" cy="' + y + '" r="' + (BR + 4) + '" fill="none" stroke="' + STATUS_COLOR[j.status] + '" stroke-width="3"/>' : '') +
      '<circle cx="' + x0 + '" cy="' + y + '" r="' + BR + '" fill="' + c + '"/>' +
      '<text x="' + x0 + '" y="' + (y + 4) + '" text-anchor="middle" style="fill:' + ink(c) + '">' + esc(num(j)) + '</text></g>';
  });

  nodes.forEach(n => {
    const x = X(n), shared = n.uses.length > 1, rows = n.uses.map(u => u.row);
    const top = Y(Math.min(...rows)), bot = Y(Math.max(...rows));
    if (shared) links += '<rect class="link" x="' + (x - 6) + '" y="' + top + '" width="12" height="' + (bot - top) + '" rx="6"/>';
    n.uses.forEach(u => {
      const y = Y(u.row), st = u.s.status, c = colorOf[u.j.id], others = n.uses.filter(v => v !== u).map(v => v.j.id);
      let mark;
      if (st === 'ko' || st === 'blocked') mark = '<circle cx="' + x + '" cy="' + y + '" r="9" fill="var(--' + st + ')"/><text class="glyph" x="' + x + '" y="' + (y + 3.5) + '" text-anchor="middle">' + GLYPH[st] + '</text>';
      else if (st === 'running') mark = '<circle cx="' + x + '" cy="' + y + '" r="9" fill="var(--card)" stroke="var(--run)" stroke-width="4"/><circle class="pulse" cx="' + x + '" cy="' + y + '" r="9"/>';
      else if (shared) mark = '<circle cx="' + x + '" cy="' + y + '" r="8" fill="var(--card)" stroke="var(--fg)" stroke-width="3"' + (st === 'pending' ? ' stroke-opacity=".45"' : '') + '/>';
      else mark = '<rect x="' + (x - 2.5) + '" y="' + (y - 2) + '" width="5" height="13" fill="' + c + '"' + (st === 'pending' ? ' opacity=".4"' : '') + '/>';
      const ids = u.s.findings ?? [];
      stations += '<g class="stn" tabindex="0" data-tip="' + esc(stepTip(u.j, u.s, F, others)) + '"><circle cx="' + x + '" cy="' + y + '" r="14" fill="transparent"/>' + mark +
        ids.map((id, i) => { const f = F[id] ?? {}, fx = x + (i - (ids.length - 1) / 2) * 9, flaky = f.state === 'flaky';
          return '<circle cx="' + fx + '" cy="' + (y - 15) + '" r="3.5" fill="' + (flaky ? 'none' : FIND_COLOR[f.category] ?? 'var(--soft)') + '"' + (flaky ? ' stroke="var(--soft)" stroke-dasharray="2 2"' : '') + '/>'; }).join('') +
        '</g>';
    });
    // One label per station, on the top row that uses it; above or below the line on alternate
    // columns, so neighbouring labels never collide and can be twice as long.
    const first = n.uses.reduce((a, b) => a.row <= b.row ? a : b), above = n.x % 2 === 1;
    const max = Math.max(8, Math.floor(((dense ? 1 : 2) * DX - 14) / 6.6));
    const text = n.label.length > max ? n.label.slice(0, max - 1) + '…' : n.label;
    const ly = dense ? Y(first.row) - 14 : Y(first.row) + (above ? -22 : 26), running = n.uses.some(u => u.s.status === 'running');
    if (!dense || shared) labels += '<text x="' + x + '" y="' + ly + '" text-anchor="middle" class="' + (shared ? 'ilbl' : '') + (running ? ' run' : '') + '">' + esc(text) + '</text>';
  });
  // Still taller than the window: scale the whole map down to fit.
  const k = Math.min(1, availH / H);
  return '<svg width="' + W * k + '" height="' + H * k + '" viewBox="0 0 ' + W + ' ' + H + '">' + zones + links + segs + stations + labels + badges + '</svg>';
}

// Runs: the page follows the newest run until you pick an older one.
const STC = { ok: 'var(--ok)', 'ok-findings': 'var(--cosm)', ko: 'var(--ko)', blocked: 'var(--blocked)', running: 'var(--run)', pending: 'var(--muted)' };
const STATUSES = ['ok', 'ok-findings', 'ko', 'blocked', 'running', 'pending'];
const short = run => String(run).slice(5).replace('T', ' ').replace(/-([0-9][0-9])$/, ':$1');
let es = null, current = null, follow = true, runList = [];
function openRun(name) {
  if (name === current && es) return;
  if (es) es.close();
  current = name;
  es = new EventSource('/events?run=' + encodeURIComponent(name));
  es.onmessage = e => { lastData = e.data; render(e.data); };
  drawRuns();
}
function runTip(r) {
  const n = s => r.journeys.filter(j => j.status === s).length, f = c => r.findings.filter(x => x.category === c).length;
  return '<b>Run ' + esc(r.run) + '</b><div class="tj">' + esc(r.status) + ' · ' + r.journeys.length + ' journeys</div>' +
    STATUSES.filter(n).map(s => '<span class="pill ' + s + '"><b>' + n(s) + '</b> ' + s + '</span>').join(' ') +
    '<p>' + f('business') + ' business · ' + f('cosmetic') + ' cosmetic findings</p>';
}
function drawRuns() {
  document.getElementById('runs').innerHTML = !runList.length ? '' : '<b>Runs</b>' +
    runList.slice().reverse().map(r => '<button type="button" class="run" data-run="' + esc(r.run) + '" aria-pressed="' + (r.run === current) + '" data-tip="' + esc(runTip(r)) + '">' +
      '<span>' + esc(short(r.run)) + (r.status !== 'done' ? ' <b class="lv">● live</b>' : '') + '</span><span class="bar">' +
      STATUSES.map(s => { const c = r.journeys.filter(j => j.status === s).length; return c ? '<i style="flex:' + c + ';background:' + STC[s] + '"></i>' : ''; }).join('') +
      '</span></button>').join('');
}
// Stacked columns, one per run: how many journeys were played, and how they ended.
// Only played journeys are stacked, so the cap number is the column height; the rest is in the tooltip.
const CHART_ST = [['ok', 'ok'], ['ok-findings', 'ok with findings'], ['ko', 'ko'], ['blocked', 'blocked']];
function historyChart(runs, width) {
  const H = 210, L = 34, T = 22, B = 34, plotH = H - T - B, n = runs.length;
  const count = (r, st) => r.journeys.filter(j => st === 'unplayed' ? j.status === 'pending' || j.status === 'running' : j.status === st).length;
  const max = Math.max(1, ...runs.map(r => r.journeys.length - count(r, 'unplayed')));
  const step = Math.max(1, Math.ceil(max / 4)), top = Math.ceil(max / step) * step;
  const band = (width - L - 8) / Math.max(n, 1), colW = Math.min(46, band * 0.62);
  const y = v => T + plotH - v / top * plotH;
  let g = '';
  for (let v = 0; v <= top; v += step) g += '<line x1="' + L + '" x2="' + (width - 4) + '" y1="' + y(v) + '" y2="' + y(v) + '" class="grid"/><text x="' + (L - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v + '</text>';
  const cols = runs.map((r, i) => {
    const cx = L + band * i + band / 2, x = cx - colW / 2, segs = CHART_ST.map(([st]) => [st, count(r, st)]).filter(([, c]) => c);
    let acc = 0, out = '';
    segs.forEach(([st, c], k) => {
      const y0 = y(acc), last = k === segs.length - 1, y1 = y(acc + c) + (last ? 0 : 2), rad = last ? Math.min(4, y0 - y1) : 0;
      // 2px surface gap between segments; rounded top on the last one only
      out += '<path class="sg ' + st + '" d="M' + x + ',' + y0 + 'V' + (y1 + rad) + 'q0,-' + rad + ' ' + rad + ',-' + rad + 'H' + (x + colW - rad) + 'q' + rad + ',0 ' + rad + ',' + rad + 'V' + y0 + 'Z"/>';
      acc += c;
    });
    const played = r.journeys.length - count(r, 'unplayed');
    const tipHtml = runTip(r) + '<p><b>' + played + '</b> of ' + r.journeys.length + ' journeys played</p>';
    return out + '<text class="cap" x="' + cx + '" y="' + (y(played) - 6) + '" text-anchor="middle">' + played + '</text>' +
      '<text x="' + cx + '" y="' + (H - 18) + '" text-anchor="middle">' + esc(short(r.run).split(' ')[0]) + '</text>' +
      '<text x="' + cx + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(short(r.run).split(' ')[1] || '') + '</text>' +
      '<rect class="hit" x="' + (cx - band / 2) + '" y="' + T + '" width="' + band + '" height="' + plotH + '" data-run="' + esc(r.run) + '" data-tip="' + esc(tipHtml) + '"/>';
  }).join('');
  const legend = CHART_ST.map(([st, label]) => '<span><i class="sw ' + st + '"></i>' + label + '</span>').join('');
  return '<figure class="chart"><figcaption><b>Journeys per run</b><span class="lg">' + legend + '</span></figcaption>' +
    '<svg width="' + width + '" height="' + H + '" viewBox="0 0 ' + width + ' ' + H + '" role="img" aria-label="Journeys per run, stacked by status; the table below lists every value">' + g + cols + '</svg></figure>';
}
// History: one row per journey, one column per run (oldest → newest); a ring marks a status change.
function drawHistory() {
  const runs = runList.slice(-30), ids = new Map();
  runs.forEach(r => r.journeys.forEach(j => ids.set(j.id, j)));
  const rows = [...ids.values()].sort((a, b) => String(a.id).localeCompare(String(b.id), undefined, { numeric: true }));
  const cnt = (r, c) => r.findings.filter(f => f.category === c).length;
  const hist = document.getElementById('history');
  hist.innerHTML = !runs.length ? '<p>No runs yet.</p>' : historyChart(runs, Math.max(320, Math.min(hist.clientWidth - 40, 140 + runs.length * 90))) + '<table><thead><tr><th></th>' +
    runs.map(r => '<th data-run="' + esc(r.run) + '" class="' + (r.run === current ? 'cur' : '') + '" data-tip="' + esc(runTip(r)) + '">' + esc(short(r.run)).replace(' ', '<br>') + '</th>').join('') + '</tr></thead><tbody>' +
    rows.map(j => '<tr><th>' + esc(j.id) + ' <small>' + esc(j.title) + '</small></th>' + runs.map((r, i) => {
      const x = r.journeys.find(y => y.id === j.id), prev = i ? runs[i - 1].journeys.find(y => y.id === j.id) : null;
      const changed = x && prev && prev.status !== x.status;
      return '<td><span class="cell ' + (x ? esc(x.status) : 'none') + (changed ? ' changed' : '') + '" data-tip="' + esc('<b>' + esc(j.id + ' · ' + j.title) + '</b><div class="tj">Run ' + esc(r.run) + '</div>' +
        (x ? '<span class="pill ' + esc(x.status) + '">' + esc(x.status) + '</span>' + (changed ? ' <i>was ' + esc(prev.status) + '</i>' : '') + (x.verdict ? '<p>' + esc(x.verdict) + '</p>' : '') : '<p>Not in this run</p>')) + '"></span></td>';
    }).join('') + '</tr>').join('') + '</tbody><tfoot>' +
    ['business', 'cosmetic'].map(c => '<tr><th>' + c + ' findings</th>' + runs.map(r => '<td style="color:' + (c === 'business' ? 'var(--ko)' : 'var(--cosm)') + '">' + (cnt(r, c) || '·') + '</td>').join('') + '</tr>').join('') +
    '</tfoot></table>';
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-run]');
  if (!b) return;
  follow = b.dataset.run === runList[runList.length - 1]?.run;
  openRun(b.dataset.run);
  if (document.documentElement.classList.contains('history')) setView('map');
});
async function refreshRuns() {
  try { runList = await (await fetch('/runs')).json(); } catch { return; }
  const newest = runList[runList.length - 1]?.run;
  if (newest && (follow || !current)) openRun(newest);
  drawRuns();
  if (document.documentElement.classList.contains('history')) drawHistory();
}
refreshRuns();
setInterval(refreshRuns, 5000);

function render(data) {
  const r = JSON.parse(data), js = withSetup(r.journeys ?? []), fs = r.findings ?? [];
  const F = Object.fromEntries(fs.map(f => [f.id, f]));
  // Colour follows the journey number, so a line keeps its colour from one run to the next.
  const colorOf = Object.fromEntries(js.map((j, i) => [j.id, PALETTE[((parseInt(num(j), 10) || i + 1) - 1) % PALETTE.length]]));
  const lines = {};
  js.forEach(j => (j.steps ?? []).forEach(s => { const id = stepId(s); if (id) (lines[id] ??= new Set()).add(j.id); }));
  document.body.className = r.status === 'done' ? 'is-done' : 'is-live';
  document.getElementById('t').textContent = 'vie — run ' + (r.run ?? '') + (r.status === 'done' ? ' (done)' : ' (live)') + (follow ? '' : ' — past run');
  const count = s => js.filter(j => j.status === s).length;
  const open = c => fs.filter(f => f.category === c && f.state !== 'flaky').length;
  document.getElementById('c').innerHTML =
    ['running','ok','ok-findings','ko','blocked','pending'].map(s => '<span class="pill ' + s + '"><b>' + count(s) + '</b> ' + s + '</span>').join(' ') +
    ' <span class="pill ko"><b>' + open('business') + '</b> business</span> <span class="pill ok-findings"><b>' + open('cosmetic') + '</b> cosmetic</span>';

  // Map follows domain order, so journeys of a domain sit on neighbouring rows.
  const byDomain = {};
  js.forEach(j => (byDomain[j.domain ?? '—'] ??= []).push(j));
  const m = document.getElementById('map'), strip = setupStrip(js);
  const availH = Math.max(260, innerHeight - (m.getBoundingClientRect().top + scrollY) - (strip ? 44 : 0) - 16);
  m.innerHTML = strip + renderMap(Object.values(byDomain).flat(), colorOf, F, availH);
  document.getElementById('d').innerHTML = Object.entries(byDomain).map(([dom, list]) => '<h2>' + esc(dom) + '</h2><div class="grid">' + list.map(j => { const c = colorOf[j.id]; return (
    '<section class="journey ' + esc(j.status) + '" style="--c:' + c + ';--ink:' + ink(c) + '">' +
      '<div class="head" data-tip="' + esc(journeyTip(j)) + '"><span class="num">' + esc(num(j)) + '</span><div><div class="title">' + esc(j.id) + ' · ' + esc(j.title) + '</div>' +
      '<div class="sub">' + esc(j.persona) + (j.kind ? ' · ' + esc(j.kind) : '') + '</div></div>' +
      '<span class="pill ' + esc(j.status) + '">' + esc(j.status) + '</span></div>' +
      (j.verdict ? '<div class="note">' + esc(j.verdict) + '</div>' : '') +
      (j.maintenance ? '<div class="note">⚠ ' + esc(j.maintenance) + '</div>' : '') +
      '<div class="line">' + [...j.setup.map(s => ({ ...s, setup: true })), ...j.steps].map((s, i, all) => {
        const id = stepId(s), others = !s.setup && id && lines[id] ? [...lines[id]].filter(x => x !== j.id) : [];
        const tags = (s.findings ?? []).map(fid => { const f = F[fid] ?? {};
          return '<span class="f ' + esc(f.category) + (f.state === 'flaky' ? ' flaky' : '') + '" title="' + esc([f.category, f.severity, f.state, f.symptom].filter(Boolean).join(' · ')) + '">' + esc(fid) + '</span>'; }).join('');
        return '<div class="st ' + esc(s.status) + (others.length ? ' inter' : '') + (s.setup ? ' setup' : '') + (!s.setup && i && all[i - 1].setup ? ' after-setup' : '') + '" data-tip="' + esc(stepTip(j, s, F, others)) + '">' +
          (tags ? '<div class="fs">' + tags + '</div>' : '') +
          '<span class="dot">' + (GLYPH[s.status] ?? '') + '</span><span class="lbl">' + esc(s.label) + '</span></div>';
      }).join('') + '</div></section>'); }).join('') + '</div>').join('');
}
</script></body></html>`;
