// Real-time dashboard for a vie run. Usage: node dashboard.mjs <run.json> [port]
// No dependencies. Watches run.json and pushes each version to browsers (SSE).
import { createServer } from 'node:http';
import { readFileSync, watchFile } from 'node:fs';

const file = process.argv[2];
const port = Number(process.argv[3] ?? 4747);
if (!file) { console.error('usage: node dashboard.mjs <run.json> [port]'); process.exit(1); }

const clients = new Set();
const read = () => { try { return JSON.stringify(JSON.parse(readFileSync(file, 'utf8'))); } catch { return null; } };
const push = (res, data) => data && res.write(`data: ${data}\n\n`);
// ponytail: 500 ms polling, fine for steps lasting seconds
watchFile(file, { interval: 500 }, () => { const d = read(); for (const c of clients) push(c, d); });

createServer((req, res) => {
  if (req.url === '/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    clients.add(res); push(res, read());
    req.on('close', () => clients.delete(res));
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(PAGE);
}).listen(port, () => console.log(`vie dashboard: http://localhost:${port}`));

const PAGE = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>vie</title>
<style>
body{font:14px system-ui;margin:2rem;color:#222;background:#fafafa}
h1{font-size:1.2rem} h2{font-size:1rem;margin-top:2rem}
.counts span{display:inline-block;margin-right:1rem;padding:.3rem .7rem;border-radius:6px;background:#eee}
.j{background:#fff;border:1px solid #ddd;border-radius:8px;padding:.7rem 1rem;margin:.5rem 0}
.steps{display:flex;flex-wrap:wrap;gap:.3rem;margin-top:.5rem}
.s{padding:.2rem .5rem;border-radius:4px;font-size:12px;border:1px solid #ccc}
.b{font-weight:600;padding:.1rem .5rem;border-radius:4px;font-size:12px}
.pending{background:#eee}.running{background:#cfe3ff}.ok{background:#d4f5d4}
.ok-findings{background:#fff1c2}.ko{background:#ffd0d0}.blocked{background:#e0d4f5}
.f{margin-left:.3rem;font-size:11px;color:#b00}
</style></head><body>
<h1 id="t">vie — waiting for run.json…</h1><div class="counts" id="c"></div><div id="d"></div>
<script>
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => '&#' + ch.charCodeAt(0) + ';');
new EventSource('/events').onmessage = e => {
  const r = JSON.parse(e.data), fs = r.findings ?? [], cat = Object.fromEntries(fs.map(f => [f.id, f.category + ' · ' + f.severity + (f.state === 'flaky' ? ' · flaky' : '')]));
  const n = c => fs.filter(f => f.category === c && f.state !== 'flaky').length, js = r.journeys ?? [];
  const st = s => js.filter(j => j.status === s).length;
  document.getElementById('t').textContent = 'vie — run ' + (r.run ?? '') + ' (' + (r.status ?? '') + ')';
  document.getElementById('c').innerHTML =
    ['ok','ok-findings','ko','blocked','running','pending'].map(s => '<span class="' + s + '">' + s + ': ' + st(s) + '</span>').join('') +
    '<span>business findings: ' + n('business') + '</span><span>cosmetic: ' + n('cosmetic') + '</span>';
  const byDomain = {};
  for (const j of js) (byDomain[j.domain ?? '—'] ??= []).push(j);
  document.getElementById('d').innerHTML = Object.entries(byDomain).map(([dom, list]) =>
    '<h2>' + esc(dom) + '</h2>' + list.map(j =>
      '<div class="j"><span class="b ' + esc(j.status) + '">' + esc(j.status) + '</span> <b>' + esc(j.id) + '</b> ' +
      esc(j.title) + ' <small>(' + esc(j.persona) + (j.kind ? ', ' + esc(j.kind) : '') + ')</small>' + (j.maintenance ? '<div><small>⚠ ' + esc(j.maintenance) + '</small></div>' : '') + (j.verdict ? '<div><small>' + esc(j.verdict) + '</small></div>' : '') +
      '<div class="steps">' + (j.steps ?? []).map(s => '<span class="s ' + esc(s.status) + '">' + esc(s.label) +
        (s.findings ?? []).map(id => '<span class="f" title="' + esc(cat[id]) + '">' + esc(id) + (String(cat[id]).startsWith('business') ? ' ●' : ' ○') + '</span>').join('') +
      '</span>').join('') + '</div></div>').join('')).join('');
};
</script></body></html>`;
