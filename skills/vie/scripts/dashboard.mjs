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
:root{color-scheme:light dark;--bg:#f6f5f1;--card:#fff;--fg:#1c1c1c;--muted:#c9c6bd;--soft:#6b6860;
  --ok:#1a9e55;--ko:#e3262d;--blocked:#7d4bc2;--run:#2f7de1;--cosm:#f0a500;
  @media (prefers-color-scheme:dark){--bg:#15161a;--card:#1f2026;--fg:#eceae4;--muted:#4a4b52;--soft:#9c9a93}}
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
<span class="tools"><button id="v" type="button">Compact view</button><button id="p" type="button">Pause animations</button></span></header>
<main id="d"></main>
<div class="legend"><span>● station: a step</span><span>⬭ interchange: a step shared with other journeys</span>
<span><span class="f">A-1</span> business finding</span><span><span class="f cosmetic">A-2</span> cosmetic</span><span><span class="f flaky">A-3</span> flaky</span></div>
<script>
const PALETTE = ['#FFCD00','#003CA6','#CF009E','#FF7E2E','#6ECA97','#837902','#FA9ABA','#6EC4E8','#B6BD00','#C9910D','#007852','#62259D','#704B1C','#E19BDF'];
const ink = h => { const n = parseInt(h.slice(1), 16); return ((n >> 16) * 299 + (n >> 8 & 255) * 587 + (n & 255) * 114) / 1000 > 150 ? '#1c1c1c' : '#fff'; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => '&#' + ch.charCodeAt(0) + ';');
const stepId = s => (String(s.label).match(/^S-[0-9]+/) || [])[0];
const GLYPH = { ko: '✕', blocked: '!' };
const btn = document.getElementById('p');
btn.onclick = () => { const on = document.documentElement.classList.toggle('paused'); btn.textContent = on ? 'Resume animations' : 'Pause animations'; };
const view = document.getElementById('v');
const setView = on => { document.documentElement.classList.toggle('compact', on); view.textContent = on ? 'Detailed view' : 'Compact view'; localStorage.vieCompact = on ? '1' : ''; };
view.onclick = () => setView(!document.documentElement.classList.contains('compact'));
setView(!!localStorage.vieCompact);

new EventSource('/events').onmessage = e => {
  const r = JSON.parse(e.data), js = r.journeys ?? [], fs = r.findings ?? [];
  const F = Object.fromEntries(fs.map(f => [f.id, f]));
  const lines = {};
  js.forEach(j => (j.steps ?? []).forEach(s => { const id = stepId(s); if (id) (lines[id] ??= new Set()).add(j.id); }));
  document.body.className = r.status === 'done' ? 'is-done' : 'is-live';
  document.getElementById('t').textContent = 'vie — run ' + (r.run ?? '') + (r.status === 'done' ? ' (done)' : ' (live)');
  const count = s => js.filter(j => j.status === s).length;
  const open = c => fs.filter(f => f.category === c && f.state !== 'flaky').length;
  document.getElementById('c').innerHTML =
    ['running','ok','ok-findings','ko','blocked','pending'].map(s => '<span class="pill ' + s + '"><b>' + count(s) + '</b> ' + s + '</span>').join(' ') +
    ' <span class="pill ko"><b>' + open('business') + '</b> business</span> <span class="pill ok-findings"><b>' + open('cosmetic') + '</b> cosmetic</span>';

  const byDomain = {};
  js.forEach((j, i) => (byDomain[j.domain ?? '—'] ??= []).push([j, PALETTE[i % PALETTE.length]]));
  document.getElementById('d').innerHTML = Object.entries(byDomain).map(([dom, list]) => '<h2>' + esc(dom) + '</h2><div class="grid">' + list.map(([j, c]) =>
    '<section class="journey ' + esc(j.status) + '" style="--c:' + c + ';--ink:' + ink(c) + '" title="' + esc([j.verdict, j.maintenance && '⚠ ' + j.maintenance].filter(Boolean).join(' — ')) + '">' +
      '<div class="head"><span class="num">' + esc(String(j.id).replace(/^J-0*/, '')) + '</span><div><div class="title">' + esc(j.id) + ' · ' + esc(j.title) + '</div>' +
      '<div class="sub">' + esc(j.persona) + (j.kind ? ' · ' + esc(j.kind) : '') + '</div></div>' +
      '<span class="pill ' + esc(j.status) + '">' + esc(j.status) + '</span></div>' +
      (j.verdict ? '<div class="note">' + esc(j.verdict) + '</div>' : '') +
      (j.maintenance ? '<div class="note">⚠ ' + esc(j.maintenance) + '</div>' : '') +
      '<div class="line">' + (j.steps ?? []).map(s => {
        const id = stepId(s), others = id ? [...lines[id]].filter(x => x !== j.id) : [];
        const tags = (s.findings ?? []).map(fid => { const f = F[fid] ?? {};
          return '<span class="f ' + esc(f.category) + (f.state === 'flaky' ? ' flaky' : '') + '" title="' + esc([f.category, f.severity, f.state, f.symptom].filter(Boolean).join(' · ')) + '">' + esc(fid) + '</span>'; }).join('');
        return '<div class="st ' + esc(s.status) + (others.length ? ' inter' : '') + '" title="' + esc(s.label + (others.length ? ' — interchange with ' + others.join(', ') : '')) + '">' +
          (tags ? '<div class="fs">' + tags + '</div>' : '') +
          '<span class="dot">' + (GLYPH[s.status] ?? '') + '</span><span class="lbl">' + esc(s.label) + '</span></div>';
      }).join('') + '</div></section>').join('') + '</div>').join('');
};
</script></body></html>`;
