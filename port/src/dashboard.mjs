// Static restoration dashboard: reads port plans, writes a self-contained site.
// No runtime dependency; safe for GitHub Pages. Every plan-provided string is escaped.
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { RPError } from './util.mjs';
import { workspaceDir } from './workspace.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATES = path.resolve(HERE, '..', 'templates', 'dashboard');
const STATUSES = ['done', 'partial', 'in_progress', 'pending', 'skipped'];

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const date = s => { const d = new Date(s); return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10); };
const pct = p => p.total ? Math.round(((p.done + p.skipped) / p.total) * 100) : 100;

function progress(plan) {
  const units = plan.units ?? [];
  const total = units.length;
  const count = s => units.filter(u => u.status === s).length;
  const done = count('done'), skipped = count('skipped'), partial = count('partial'), pending = count('in_progress') + count('pending');
  return { done, skipped, partial, pending, total, percent: pct({ done, skipped, total }) };
}

function summarize(plan, publicMode = false) {
  const p = progress(plan);
  const v = plan.lastVerify ?? null;
  const src = String(plan.source ?? '');
  return {
    id: plan.id,
    name: plan.name ?? plan.id,
    from: plan.from ?? '?',
    to: plan.to ?? '?',
    rustTrack: plan.rustTrack ?? null,
    source: publicMode ? path.basename(src.replace(/[\\/]+$/, '')) || 'source' : src,
    updated: plan.updated ?? plan.created ?? '',
    progress: p,
    verify: v ? { at: v.at, passed: !!v.passed, errors: v.errors ?? 0, warnings: v.warnings ?? 0 } : null,
    units: (plan.units ?? []).map(u => ({
      id: u.id, source: u.source, target: u.target ?? '', kind: u.kind ?? 'script', action: u.action ?? '',
      status: u.status ?? 'pending', risk: u.risk ?? '', lines: u.lines ?? null,
      portMarkers: u.portMarkers ?? null, leftovers: u.leftovers ?? null, notes: u.notes ?? '',
    })),
    recent: (plan.log ?? []).slice(-20).reverse().map(l => ({ at: l.at, event: l.event ?? '', unit: l.unit ?? '', status: l.status ?? '' })),
  };
}

async function readPlanFile(file) {
  try {
    const plan = JSON.parse(await fs.readFile(file, 'utf8'));
    return plan && plan.id && Array.isArray(plan.units) ? plan : null;
  } catch { return null; }
}

/** Read `<dir>/<id>/plan.json` and `<dir>/*.json`; ignore anything else. */
export async function loadPlans(dir, { public: publicMode = false } = {}) {
  const plans = [], skipped = [];
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(e => { throw new RPError(e.code === 'ENOENT' ? 'NOT_FOUND' : 'INVALID_ARGUMENT', `Cannot read plans folder ${dir}: ${e.code ?? e.message}`); });
  for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const file = e.isDirectory() ? path.join(dir, e.name, 'plan.json') : e.name.endsWith('.json') ? path.join(dir, e.name) : null;
    if (!file) continue;
    const plan = await readPlanFile(file);
    if (plan) plans.push(summarize(plan, publicMode));
    else skipped.push(e.name);
  }
  plans.sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
  return { plans, skipped };
}

const route = p => `${p.from} → ${p.to}`;

function page({ title, root, body, generated, description }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Red+Hat+Display:wght@600&family=Red+Hat+Text:wght@400;500&family=Red+Hat+Mono:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${root}tokens.css">
<link rel="stylesheet" href="${root}base.css">
<link rel="stylesheet" href="${root}dashboard.css">
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="topbar">
  <div class="container topbar__inner">
    <a class="brand" href="${root}index.html">ReversePort <span class="brand__sub">restoration ledger</span></a>
    <p class="topbar__meta">Generated ${esc(generated)}</p>
  </div>
</header>
<main id="main" class="container">
${body}
</main>
<footer class="foot">
  <div class="container foot__inner">
    <p>Figures read from <span class="num">plan.json</span> at generation time. Regenerate with <span class="num">reverseport dashboard</span>.</p>
    <p class="muted">Preservation-only: unencrypted builds you may lawfully analyse. <a href="https://github.com/laaielichter/Reverseport">Upstream project</a>.</p>
  </div>
</footer>
<script src="${root}dashboard.js" defer></script>
</body>
</html>
`;
}

const chip = (status) => `<span class="chip chip--${esc(status)}">${esc(status.replace('_', ' '))}</span>`;

function figures(plans) {
  const units = plans.reduce((n, p) => n + p.progress.total, 0);
  const done = plans.reduce((n, p) => n + p.progress.done + p.progress.skipped, 0);
  const verified = plans.filter(p => p.verify?.passed).length;
  const failing = plans.filter(p => p.verify && !p.verify.passed).length;
  return `<section class="figures" aria-label="Workspace totals">
  <div class="figure"><span class="figure__value num">${plans.length}</span><span class="figure__label">plans</span></div>
  <div class="figure"><span class="figure__value num">${units}</span><span class="figure__label">units</span></div>
  <div class="figure"><span class="figure__value num">${done}</span><span class="figure__label">handled</span></div>
  <div class="figure"><span class="figure__value num">${verified}/${plans.length}</span><span class="figure__label">verified${failing ? ` <span class="figure__bad">(${failing} failing)</span>` : ''}</span></div>
</section>`;
}

function rail(plans) {
  if (!plans.length) return '';
  const strips = plans.map(p => {
    const ticks = p.units.map(u => `<span class="tick tick--${esc(u.status)}" title="${esc(`${u.id} · ${u.source} · ${u.status}`)}"></span>`).join('');
    return `<a class="rail__plan" href="plan/${esc(p.id)}.html">
  <span class="rail__top"><span class="rail__name">${esc(p.name)}</span><span class="rail__pct num">${p.progress.percent}%</span></span>
  <span class="rail__ticks" role="img" aria-label="${esc(`${p.progress.done} done, ${p.progress.partial} partial, ${p.progress.pending} pending, ${p.progress.skipped} skipped`)}">${ticks}</span>
</a>`;
  }).join('\n');
  return `<section class="band" aria-labelledby="rail-head">
  <div class="band__head"><h2 id="rail-head">Unit rail</h2><p class="section-note">One mark per unit, coloured by status. Open a plan for the table.</p></div>
  <div class="rail">${strips}</div>
</section>`;
}

function plansTable(plans) {
  if (!plans.length) {
    return `<section class="empty" aria-labelledby="empty-head">
  <h2 id="empty-head">No plans in this folder</h2>
  <p>Point the generator at a workspace ports folder, or commit a plan next to the project:</p>
  <pre class="code">reverseport plan ./Game --to rust --output ./ports/Game
reverseport dashboard --plans ./ports --out ./dashboard</pre>
  <p class="muted">A plan folder holds <span class="num">&lt;id&gt;/plan.json</span>; <span class="num">PORT-PLAN.md</span> stays in the output.</p>
</section>`;
  }
  const rows = plans.map(p => {
    const v = p.verify;
    const verified = v ? `<span class="chip chip--${v.passed ? 'done' : 'fail'}">${v.passed ? 'pass' : 'fail'}</span>${v.errors + v.warnings ? ` <span class="muted num">${v.errors + v.warnings} finding${v.errors + v.warnings === 1 ? '' : 's'}</span>` : ''}` : '<span class="muted">not yet</span>';
    return `<tr>
  <td><a class="plan-link" href="plan/${esc(p.id)}.html">${esc(p.name)}</a><span class="row-sub num">${esc(p.id)}</span></td>
  <td>${esc(route(p))}${p.rustTrack ? `<span class="row-sub">${esc(p.rustTrack)} track</span>` : ''}</td>
  <td class="num">${p.progress.total}</td>
  <td><span class="bar" role="img" aria-label="${p.progress.percent}% complete"><span class="bar__fill" style="width:${p.progress.percent}%"></span></span> <span class="num muted">${p.progress.done + p.progress.skipped}/${p.progress.total} (${p.progress.percent}%)</span></td>
  <td>${verified}</td>
  <td class="num muted">${esc(date(p.updated))}</td>
</tr>`;
  }).join('\n');
  return `<section class="band" aria-labelledby="plans-head">
  <div class="band__head"><h2 id="plans-head">Plans</h2><p class="section-note">Ordered by last change. A failing verification is a port with open findings, not a failed build.</p></div>
  <div class="table-wrap">
    <table class="ledger">
      <thead><tr><th scope="col">Plan</th><th scope="col">Route</th><th scope="col" class="num">Units</th><th scope="col">Progress</th><th scope="col">Verified</th><th scope="col">Updated</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>
</section>`;
}

export function overviewHtml({ plans, generated, skipped = [] }) {
  const body = `<header class="masthead">
  <h1>Restoration ledger</h1>
  <p class="lead">Every planned port in this workspace, unit by unit, with the verification state behind it.</p>
</header>
${figures(plans)}
${rail(plans)}
${plansTable(plans)}
${skipped.length ? `<p class="muted skipped">Skipped ${skipped.length} file(s) that are not plans: ${esc(skipped.join(', '))}</p>` : ''}`;
  return page({ title: 'Restoration ledger · ReversePort', root: '', body, generated, description: 'Port progress, units and verification for a game preservation workspace.' });
}

function unitsTable(plan) {
  if (!plan.units.length) return '<p class="muted">This plan has no units.</p>';
  const rows = plan.units.map(u => `<tr data-status="${esc(u.status)}" data-kind="${esc(u.kind)}" data-search="${esc(`${u.id} ${u.source} ${u.target} ${u.kind} ${u.action}`.toLowerCase())}">
  <td class="num">${esc(u.id)}</td>
  <td><span class="path">${esc(u.source)}</span><span class="row-sub path">${esc(u.target)}</span></td>
  <td>${esc(u.kind)}<span class="row-sub">${esc(u.action)}</span></td>
  <td>${chip(u.status)}</td>
  <td>${u.risk ? `<span class="risk risk--${esc(u.risk)}">${esc(u.risk)}</span>` : '<span class="muted">—</span>'}</td>
  <td class="num">${u.portMarkers == null ? '<span class="muted">—</span>' : esc(u.portMarkers)}${u.leftovers ? ` <span class="muted">/ ${esc(u.leftovers)} left</span>` : ''}</td>
</tr>`).join('\n');
  return `<div class="controls" role="search">
  <div class="field"><label for="filter-q">Filter</label><input id="filter-q" type="search" placeholder="unit, source or target" autocomplete="off"></div>
  <div class="field"><label for="filter-status">Status</label><select id="filter-status"><option value="">all</option>${STATUSES.map(s => `<option value="${s}">${s.replace('_', ' ')}</option>`).join('')}</select></div>
  <div class="field"><label for="filter-kind">Kind</label><select id="filter-kind"><option value="">all</option>${[...new Set(plan.units.map(u => u.kind))].sort().map(k => `<option value="${esc(k)}">${esc(k)}</option>`).join('')}</select></div>
  <p class="filter-count num" id="filter-count" aria-live="polite">${plan.units.length} of ${plan.units.length} units</p>
</div>
<div class="table-wrap">
  <table class="ledger ledger--units" id="units">
    <thead><tr><th scope="col" class="num">Unit</th><th scope="col">Source → target</th><th scope="col">Kind</th><th scope="col">Status</th><th scope="col">Risk</th><th scope="col" class="num">Markers</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <p class="empty-row" id="no-matches" hidden>No unit matches this filter.</p>
</div>`;
}

function verifyBlock(plan) {
  const v = plan.verify;
  if (!v) return `<section class="panel" aria-labelledby="verify-head"><h2 id="verify-head">Verification</h2><p>No verification recorded yet. Run <span class="num">port_verify</span> and regenerate.</p></section>`;
  return `<section class="panel" aria-labelledby="verify-head">
  <h2 id="verify-head">Verification</h2>
  <p><span class="chip chip--${v.passed ? 'done' : 'fail'}">${v.passed ? 'passed' : 'open findings'}</span> <span class="muted num">${esc(date(v.at))}</span></p>
  <p class="muted">${v.errors} error(s), ${v.warnings} warning(s). Passing static verification is not a build; run <span class="num">cargo check</span> in the output.</p>
</section>`;
}

function recentBlock(plan) {
  if (!plan.recent.length) return '';
  const rows = plan.recent.map(l => `<li><span class="num muted">${esc(date(l.at))}</span> <span class="event">${esc(l.event)}</span>${l.unit ? ` <span class="num">${esc(l.unit)}</span>` : ''}${l.status ? ` ${chip(l.status)}` : ''}</li>`).join('');
  return `<section class="panel" aria-labelledby="recent-head"><h2 id="recent-head">Recent work</h2><ol class="timeline">${rows}</ol></section>`;
}

export function planHtml(plan, { generated } = {}) {
  const body = `<nav class="crumbs" aria-label="Breadcrumb"><a href="../index.html">Overview</a> <span aria-hidden="true">/</span> <span>${esc(plan.name)}</span></nav>
<header class="masthead masthead--plan">
  <h1>${esc(plan.name)}</h1>
  <p class="lead">Port from <span class="num">${esc(plan.from)}</span> to <span class="num">${esc(plan.to)}</span>${plan.rustTrack ? `, <span class="num">${esc(plan.rustTrack)}</span> track` : ''}.</p>
  <p class="source-line">Source: <span class="path">${esc(plan.source)}</span></p>
</header>
<section class="figures" aria-label="Plan totals">
  <div class="figure"><span class="figure__value num">${plan.progress.total}</span><span class="figure__label">units</span></div>
  <div class="figure"><span class="figure__value num">${plan.progress.done + plan.progress.skipped}</span><span class="figure__label">handled</span></div>
  <div class="figure"><span class="figure__value num">${plan.progress.partial}</span><span class="figure__label">partial</span></div>
  <div class="figure"><span class="figure__value num">${plan.progress.pending}</span><span class="figure__label">pending</span></div>
</section>
${verifyBlock(plan)}
<section class="band" aria-labelledby="units-head">
  <div class="band__head"><h2 id="units-head">Units</h2><p class="section-note">The port order. Filter by status or path; the URL keeps the filter.</p></div>
  ${unitsTable(plan)}
</section>
${recentBlock(plan)}`;
  return page({ title: `${plan.name} · Restoration ledger`, root: '../', body, generated, description: `Port progress for ${plan.name}.` });
}

export async function buildDashboard({ plans, out, title, public: publicMode = false } = {}) {
  const plansDir = plans ? path.resolve(plans) : await workspaceDir('ports');
  const outDir = out ? path.resolve(out) : path.join(plansDir, '_dashboard');
  const { plans: list, skipped } = await loadPlans(plansDir, { public: publicMode });
  const generated = new Date().toISOString().replace('T', ' ').slice(0, 16);
  await fs.mkdir(path.join(outDir, 'plan'), { recursive: true });
  for (const f of ['tokens.css', 'base.css', 'dashboard.css', 'dashboard.js']) {
    await fs.copyFile(path.join(TEMPLATES, f), path.join(outDir, f));
  }
  const files = [];
  await fs.writeFile(path.join(outDir, 'index.html'), overviewHtml({ plans: list, generated, skipped }));
  files.push('index.html');
  for (const p of list) {
    await fs.writeFile(path.join(outDir, 'plan', `${p.id}.html`), planHtml(p, { generated }));
    files.push(`plan/${p.id}.html`);
  }
  await fs.writeFile(path.join(outDir, 'data.json'), JSON.stringify({ generated, plans: list, skipped }, null, 2) + '\n');
  files.push('data.json');
  return { out: outDir, title: title ?? 'Restoration ledger', plans: list.length, units: list.reduce((n, p) => n + p.progress.total, 0), skipped, files };
}

/** Serve the generated folder on loopback only. */
export function serveDashboard(dir, { port = 4173 } = {}) {
  const root = path.resolve(dir);
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml' };
  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      const rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
      const file = path.resolve(root, `.${rel}`);
      if (!file.startsWith(root + path.sep) && file !== root) { res.writeHead(403).end('Forbidden'); return; }
      try {
        const body = await fs.readFile(file);
        res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
        res.end(body);
      } catch { res.writeHead(404).end('Not found'); }
    });
    server.on('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}
