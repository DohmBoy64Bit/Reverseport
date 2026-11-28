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

let n = 0;
async function planFor(name, to = 'rust') {
  const output = path.join(dir, `out-${name}-${n++}`);
  const result = await callTool('port_plan', { source: path.join(F, name), to, output });
  const stored = JSON.parse(await fs.readFile(path.join(process.env.REVERSEPORT_HOME, 'ports', result.planId, 'plan.json'), 'utf8'));
  return { result, plan: stored, output };
}

test('rust plan uses idiomatic targets and actions', async () => {
  const { result, plan } = await planFor('rust-mini');
  assert.equal(result.to, 'rust');
  assert.equal(result.rustTrack, 'std');
  assert.equal(result.from, 'cpp');
  assert.equal(result.map, 'cpp->rust');
  assert.equal(plan.rustTrack, 'std');
  assert.equal(plan.sourceLanguage, 'cpp');

  const by = Object.fromEntries(plan.units.map(u => [u.source, u]));
  assert.equal(by['Game/Player.cpp'].target, 'src/game/player.rs');
  assert.equal(by['Game/Type.cpp'].target, 'src/game/type_.rs');
  assert.equal(by['Main.cpp'].target, 'src/main.rs');
  assert.equal(by['Assets/icon.png'].target, 'assets/icon.png');
  assert.equal(by['Assets/icon.png'].action, 'copy');
  assert.equal(by['World/Terrain.cpp'].action, 'translate');
});

test('a header merges into its implementation unit', async () => {
  const { plan } = await planFor('rust-mini');
  const header = plan.units.find(u => u.source === 'Game/Player.h');
  const impl = plan.units.find(u => u.source === 'Game/Player.cpp');
  assert.equal(header.action, 'merge');
  assert.equal(header.status, 'skipped');
  assert.equal(header.mergedInto, impl.id);
  assert.deepEqual(impl.relatedSources, ['Game/Player.h']);
  assert.equal(plan.units.filter(u => u.target === 'src/game/player.rs' && u.action !== 'merge').length, 1);
});

test('header-heavy projects still reach the cpp->rust map', async () => {
  const { plan } = await planFor('rust-headers');
  assert.equal(plan.from, 'cpp');
  assert.equal(plan.sourceLanguage, 'c-header');
  assert.equal(plan.map, 'cpp->rust');
});

test('std scenes get a neutral spec from port_scene', async () => {
  const { plan } = await planFor('godot-mini');
  const scene = plan.units.find(u => u.kind === 'scene');
  assert.ok(scene, 'a scene unit exists');
  const r = await callTool('port_scene', { planId: plan.id, unit: scene.id });
  const spec = JSON.parse(await fs.readFile(r.written[0], 'utf8'));
  assert.equal(spec.format, 'reverseport-scene');
  assert.ok(spec.root);
});
