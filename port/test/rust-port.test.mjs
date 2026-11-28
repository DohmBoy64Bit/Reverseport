import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { tempDir } from './helpers.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const F = path.join(HERE, 'fixtures');
const dir = await tempDir();
process.env.REVERSEPORT_HOME = path.join(dir, 'home');
const { callTool } = await import('../src/tools.mjs');

const CANNED = {
  'Engine/Math.cpp': `#[derive(Clone, Copy)]
pub struct Vec3 { pub x: f32, pub y: f32, pub z: f32 }

pub fn add(a: Vec3, b: Vec3) -> Vec3 { Vec3 { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z } }
pub fn length(v: Vec3) -> f32 { (v.x * v.x + v.y * v.y + v.z * v.z).sqrt() }
`,
  'Game/Player.cpp': `use crate::engine::math::{add, Vec3};

pub struct Player { pub position: Vec3, pub health: i32 }

impl Player {
    pub fn new() -> Self { Self { position: Vec3 { x: 0.0, y: 0.0, z: 0.0 }, health: 100 } }
    pub fn update(&mut self, dt: f32) { self.position = add(self.position, Vec3 { x: dt, y: 0.0, z: 0.0 }); }
    pub fn take_damage(&mut self, amount: i32) { self.health = (self.health - amount).max(0); }
}
`,
  'Game/Enemy.cpp': `use crate::game::player::Player;
use crate::engine::math::{add, Vec3};

pub fn update_enemy(player: &mut Player, dt: f32) {
    player.position = add(player.position, Vec3 { x: 0.0, y: 0.0, z: dt });
}
`,
  'Game/Type.cpp': `pub fn use_type_name() -> i32 { 1 }
`,
  'World/Terrain.cpp': `use crate::engine::math::Vec3;

pub fn terrain_height(p: Vec3) -> f32 { p.y }
`,
  'Main.cpp': `use rust_mini::game::player::Player;

fn main() {
    let mut player = Player::new();
    player.update(0.016);
}
`,
};

async function planFor() {
  const output = path.join(dir, 'out');
  const result = await callTool('port_plan', { source: path.join(F, 'rust-mini'), to: 'rust', output });
  const plan = JSON.parse(await fs.readFile(path.join(process.env.REVERSEPORT_HOME, 'ports', result.planId, 'plan.json'), 'utf8'));
  return { result, plan, output };
}

async function portAll(plan) {
  for (const u of plan.units) {
    if (u.kind !== 'script' || u.status === 'skipped') continue;
    const content = CANNED[u.source];
    assert.ok(content, `no canned port for ${u.source}`);
    await callTool('port_write', { planId: plan.id, unit: u.id, content });
  }
}

test('a full rust port passes verify and keeps the module tree compiling', async () => {
  const { result, plan } = await planFor();
  assert.equal(result.rustTrack, 'std');

  const lib = await fs.readFile(path.join(result.output, 'src/lib.rs'), 'utf8');
  assert.match(lib, /pub mod engine;/);
  assert.match(lib, /pub mod game;/);
  assert.match(lib, /pub mod world;/);
  const cargoToml = await fs.readFile(path.join(result.output, 'Cargo.toml'), 'utf8');
  assert.match(cargoToml, /edition = "2024"/);

  await portAll(plan);
  await callTool('port_copy_assets', { planId: plan.id });

  const verify = await callTool('port_verify', { planId: plan.id });
  assert.equal(verify.passed, true, JSON.stringify(verify.warnings, null, 2));
  assert.equal(verify.leftovers, 0);
  assert.equal(verify.missingSymbols, 0);
  assert.equal(verify.dormant, 0);
  assert.equal(verify.behaviour, 0);

  const built = await fs.readFile(path.join(result.output, 'src/game/player.rs'), 'utf8');
  assert.match(built, /pub fn take_damage/);

  if (spawnSync('cargo', ['--version'], { stdio: 'ignore' }).status === 0) {
    const r = spawnSync('cargo', ['check', '--quiet'], { cwd: result.output, encoding: 'utf8', timeout: 120000 });
    assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
  }
});

test('a hollow rust port fails verify', async () => {
  const { result, plan } = await planFor();
  for (const u of plan.units) {
    if (u.kind !== 'script' || u.status === 'skipped') continue;
    const hollow = u.source === 'Game/Player.cpp'
      ? 'pub struct Player;\nimpl Player { pub fn update(&mut self) { todo!() } pub fn take_damage(&mut self) { todo!() } }\n'
      : CANNED[u.source];
    await callTool('port_write', { planId: plan.id, unit: u.id, content: hollow });
  }
  await callTool('port_copy_assets', { planId: plan.id });
  const verify = await callTool('port_verify', { planId: plan.id });
  assert.equal(verify.passed, false);
  assert.ok(verify.warnings.some(w => w.issue && /Rust findings/.test(w.issue)));
});
