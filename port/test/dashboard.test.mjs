import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildDashboard, serveDashboard } from '../src/dashboard.mjs';

const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'rp-dashboard-'));
const plans = path.join(dir, 'plans');
const out = path.join(dir, 'out');
await fs.mkdir(path.join(plans, 'demo'), { recursive: true });
await fs.writeFile(path.join(plans, 'demo', 'plan.json'), JSON.stringify({
  id: 'demo-to-rust-ab12',
  name: 'Demo <script>alert(1)</script>',
  from: 'cpp',
  to: 'rust',
  rustTrack: 'std',
  source: 'F:/games/Demo',
  updated: '2026-11-28T10:00:00.000Z',
  units: [
    { id: 'u001', source: 'Game/Player.cpp', target: 'src/game/player.rs', kind: 'script', action: 'translate', status: 'done' },
    { id: 'u002', source: 'Game/Enemy.cpp', target: 'src/game/enemy.rs', kind: 'script', action: 'translate', status: 'partial', portMarkers: 2, leftovers: 1 },
    { id: 'u003', source: 'Assets/icon.png', target: 'assets/icon.png', kind: 'asset', action: 'copy', status: 'done' },
  ],
  lastVerify: { at: '2026-11-28T11:00:00.000Z', passed: false, errors: 0, warnings: 2 },
  log: [{ at: '2026-11-28T10:30:00.000Z', event: 'write', unit: 'u001', status: 'done' }],
}));

test('the dashboard renders plans, units and escaped names', async () => {
  const r = await buildDashboard({ plans, out });
  assert.equal(r.plans, 1);
  assert.equal(r.units, 3);
  const index = await fs.readFile(path.join(out, 'index.html'), 'utf8');
  assert.match(index, /Demo &lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(index, /<script>alert\(1\)<\/script>/);
  assert.match(index, /Unit rail/);
  assert.match(index, /67%/);
  assert.match(index, /open findings/);
  const detail = await fs.readFile(path.join(out, 'plan', 'demo-to-rust-ab12.html'), 'utf8');
  assert.match(detail, /Game\/Player\.cpp/);
  assert.match(detail, /data-status="partial"/);
  assert.match(detail, /2 of 2|3 of 3/);
  const data = JSON.parse(await fs.readFile(path.join(out, 'data.json'), 'utf8'));
  assert.equal(data.plans[0].name, 'Demo <script>alert(1)</script>');
  for (const f of ['tokens.css', 'base.css', 'dashboard.css', 'dashboard.js']) assert.ok(await fs.stat(path.join(out, f)));
});

test('an empty plans folder renders the empty state', async () => {
  const empty = path.join(dir, 'empty');
  await fs.mkdir(empty, { recursive: true });
  const r = await buildDashboard({ plans: empty, out: path.join(dir, 'empty-out') });
  assert.equal(r.plans, 0);
  const index = await fs.readFile(path.join(r.out, 'index.html'), 'utf8');
  assert.match(index, /No plans in this folder/);
});

test('the local server serves the generated site on loopback', async () => {
  const r = await buildDashboard({ plans, out: path.join(dir, 'serve-out') });
  const server = await serveDashboard(r.out, { port: 0 });
  try {
    const { port } = server.address();
    const res = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(res.status, 200);
    assert.match(await res.text(), /Restoration ledger/);
    const denied = await fetch(`http://127.0.0.1:${port}/../plans/demo/plan.json`);
    assert.notEqual(denied.status, 200);
  } finally {
    server.close();
  }
});

test('the front door exposes the dashboard command', () => {
  const bin = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'bin', 'reverseport.mjs');
  const out = path.join(dir, 'cli-out');
  const r = spawnSync(process.execPath, [bin, 'dashboard', '--plans', plans, '--out', out, '--public'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(fsSync.existsSync(path.join(out, 'index.html')));
});
