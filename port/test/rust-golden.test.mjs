import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tempDir } from './helpers.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const F = path.join(HERE, 'fixtures');
const dir = await tempDir();
process.env.REVERSEPORT_HOME = path.join(dir, 'home');
const { callTool } = await import('../src/tools.mjs');

const DROP = new Set(['planId', 'output', 'created', 'updated', 'started', 'finished', 'at', 'planFile', 'resume', 'next', 'nextCall', 'sourceFile', 'written', 'files', 'file', 'planFileError']);

function scrub(value) {
  if (Array.isArray(value)) return value.map(scrub);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) if (!DROP.has(k) && v !== undefined) out[k] = scrub(v);
    return out;
  }
  if (typeof value === 'string') return value.split(dir).join('<tmp>').split(F).join('<fixtures>');
  return value;
}

test('the full rust report matches the checked-in golden', async () => {
  const output = path.join(dir, 'out');
  const planned = await callTool('port_plan', { source: path.join(F, 'rust-mini'), to: 'rust', output });
  const plan = JSON.parse(await fs.readFile(path.join(process.env.REVERSEPORT_HOME, 'ports', planned.planId, 'plan.json'), 'utf8'));

  for (const u of plan.units) {
    if (u.kind !== 'script' || u.status === 'skipped') continue;
    const content = await fs.readFile(path.join(F, 'rust-mini-ported', u.target), 'utf8');
    await callTool('port_write', { planId: plan.id, unit: u.id, content });
  }
  await callTool('port_copy_assets', { planId: plan.id });

  const report = scrub({
    status: await callTool('port_status', { planId: plan.id }),
    verify: await callTool('port_verify', { planId: plan.id }),
  });
  const goldenFile = path.join(F, 'rust-golden.json');
  if (process.env.UPDATE_GOLDEN === '1') {
    await fs.writeFile(goldenFile, JSON.stringify(report, null, 2) + '\n');
  }
  const golden = JSON.parse(await fs.readFile(goldenFile, 'utf8'));
  assert.deepEqual(report, golden);
});
