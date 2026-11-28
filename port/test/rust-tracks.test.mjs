import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tempDir } from './helpers.mjs';
import { RUST_TRACKS, rustTargetPath } from '../src/rust.mjs';
import { rustScaffold } from '../src/rust-scaffold.mjs';
import { rustFindings } from '../src/rust-verify.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const F = path.join(HERE, 'fixtures');
const dir = await tempDir();
process.env.REVERSEPORT_HOME = path.join(dir, 'home');
const { callTool } = await import('../src/tools.mjs');

test('bevy and wgpu tracks declare their crates and starters', () => {
  assert.equal(RUST_TRACKS.bevy.crateDependencies.bevy, '0.17');
  assert.match(RUST_TRACKS.bevy.mainTemplate, /App::new\(\)/);
  assert.equal(RUST_TRACKS.wgpu.crateDependencies.wgpu, '27');
  assert.match(RUST_TRACKS.wgpu.mainTemplate, /EventLoop::new/);
  assert.match(RUST_TRACKS.wgpu.extraFiles['src/gfx.rs'], /surface\.configure/);
});

test('scenes go to spawner modules on bevy and wgpu', () => {
  assert.equal(rustTargetPath('Scenes/Main.tscn', 'scene', { to: 'rust', from: 'godot', rustTrack: 'bevy' }), 'src/scenes/main.rs');
  assert.equal(rustTargetPath('Scenes/Main.tscn', 'scene', { to: 'rust', from: 'godot', rustTrack: 'wgpu' }), 'src/scenes/main.rs');
  assert.equal(rustTargetPath('Scenes/Main.tscn', 'scene', { to: 'rust', from: 'godot', rustTrack: 'std' }), 'ReversePort/Scenes/Main.scene.json');
});

test('bevy scaffold adds the dependency, app and scene module', () => {
  const files = rustScaffold({
    name: 'Bevy Game',
    rustTrack: 'bevy',
    units: [
      { kind: 'script', source: 'Main.cpp', target: 'src/main.rs' },
      { kind: 'scene', source: 'Scenes/Main.tscn', target: 'src/scenes/main.rs' },
    ],
  });
  assert.match(files['Cargo.toml'], /bevy = "0\.17"/);
  assert.match(files['src/main.rs'], /App::new\(\)/);
  assert.match(files['src/lib.rs'], /pub mod game;|pub mod scenes;/);
  assert.match(files['src/scenes.rs'], /pub mod main;/);
});

test('wgpu scaffold adds gfx and declares it', () => {
  const files = rustScaffold({ name: 'Wgpu Game', rustTrack: 'wgpu', units: [{ kind: 'script', source: 'Main.cpp', target: 'src/main.rs' }] });
  assert.match(files['Cargo.toml'], /wgpu = "27"/);
  assert.match(files['src/gfx.rs'], /surface\.configure/);
  assert.match(files['src/lib.rs'], /pub mod gfx;/);
});

test('bevy systems must be added; wgpu surfaces must be configured', () => {
  const bevy = rustFindings({ track: 'bevy', sourceText: 'void Update() {}', targetText: 'fn move_player(q: Query<&mut Transform>) {}' });
  assert.ok(bevy.some(f => f.kind === 'system-unwired'));
  const wgpu = rustFindings({ track: 'wgpu', sourceText: 'void Render() {}', targetText: 'let surface = instance.create_surface(window); let adapter = instance.request_adapter(&Default::default());' });
  assert.ok(wgpu.some(f => f.kind === 'surface-unconfigured'));
  assert.ok(wgpu.some(f => f.kind === 'device-missing'));
});

test('a godot plan to bevy uses the bevy map and scene targets', async () => {
  const output = path.join(dir, 'bevy-out');
  const r = await callTool('port_plan', { source: path.join(F, 'godot-mini'), to: 'rust', rustTrack: 'bevy', output });
  assert.equal(r.rustTrack, 'bevy');
  assert.equal(r.map, 'godot->bevy');
  const plan = JSON.parse(await fs.readFile(path.join(process.env.REVERSEPORT_HOME, 'ports', r.planId, 'plan.json'), 'utf8'));
  const scene = plan.units.find(u => u.kind === 'scene');
  assert.ok(scene, 'a scene unit exists');
  assert.match(scene.target, /^src\/scenes\/.*\.rs$/);
  assert.equal(scene.action, 'convert-scene');

  const converted = await callTool('port_scene', { planId: r.planId, unit: scene.id });
  assert.equal(converted.track, 'bevy');
  const text = await fs.readFile(path.join(converted.written[0]), 'utf8');
  assert.match(text, /commands\.spawn/);
  assert.match(text, /Name::new/);
});

test('a godot plan to wgpu writes a scene-graph module', async () => {
  const output = path.join(dir, 'wgpu-out');
  const r = await callTool('port_plan', { source: path.join(F, 'godot-mini'), to: 'rust', rustTrack: 'wgpu', output });
  assert.equal(r.map, 'godot->wgpu');
  const plan = JSON.parse(await fs.readFile(path.join(process.env.REVERSEPORT_HOME, 'ports', r.planId, 'plan.json'), 'utf8'));
  const scene = plan.units.find(u => u.kind === 'scene');
  const converted = await callTool('port_scene', { planId: r.planId, unit: scene.id });
  assert.equal(converted.track, 'wgpu');
  const text = await fs.readFile(path.join(converted.written[0]), 'utf8');
  assert.match(text, /pub struct SceneNode/);
  assert.match(text, /pub fn scene\(\)/);
});

test('the generated scene modules parse as Rust', { skip: spawnSync('rustfmt', ['--version'], { stdio: 'ignore' }).status === 0 ? false : 'rustfmt not installed' }, async () => {
  const { bevySceneModule, wgpuSceneModule } = await import('../src/rust-scene.mjs');
  const tree = { name: 'Root', type: 'Node3D', transform: { position: [1, 2, 3], rotation: [0, 0, 0, 1], scale: [1, 1, 1] }, children: [{ name: 'Child', type: 'MeshInstance3D', transform: { position: [0, 1, 0] } }] };
  for (const [name, text] of [['bevy', bevySceneModule(tree)], ['wgpu', wgpuSceneModule(tree)]]) {
    const file = path.join(dir, `${name}-scene.rs`);
    await fs.writeFile(file, text);
    const r = spawnSync('rustfmt', ['--edition', '2024', '--emit', 'stdout', file], { encoding: 'utf8' });
    assert.equal(r.status, 0, `${name}: ${r.stderr}`);
  }
});
