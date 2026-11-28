import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { rustScaffold, rustModules } from '../src/rust-scaffold.mjs';

const plan = {
  name: 'Rust Mini',
  rustTrack: 'std',
  units: [
    { kind: 'script', source: 'Game/Player.cpp', target: 'src/game/player.rs' },
    { kind: 'script', source: 'Game/Enemy.cpp', target: 'src/game/enemy.rs' },
    { kind: 'script', source: 'Engine/Math.cpp', target: 'src/engine/math.rs' },
    { kind: 'script', source: 'Main.cpp', target: 'src/main.rs' },
    { kind: 'asset', source: 'Assets/icon.png', target: 'assets/icon.png' },
  ],
};

test('scaffold declares a resolvable module tree', () => {
  const files = rustScaffold(plan);
  assert.match(files['Cargo.toml'], /name = "rust_mini"/);
  assert.match(files['Cargo.toml'], /edition = "2024"/);
  assert.match(files['src/lib.rs'], /pub mod engine;/);
  assert.match(files['src/lib.rs'], /pub mod game;/);
  assert.match(files['src/game.rs'], /pub mod enemy;/);
  assert.match(files['src/game.rs'], /pub mod player;/);
  assert.match(files['src/main.rs'], /fn main/); // replaced by Main.cpp
  assert.match(files['src/game/player.rs'], /placeholder for Game\/Player.cpp/);
  assert.match(files['.gitignore'], /target/);
});

test('nested modules get their directory module file', () => {
  const files = rustScaffold({
    name: 'Nested',
    units: [
      { kind: 'script', source: 'Game/UI/Hud.cpp', target: 'src/game/ui/hud.rs' },
      { kind: 'script', source: 'Game/UI/Menu.cpp', target: 'src/game/ui/menu.rs' },
    ],
  });
  assert.match(files['src/lib.rs'], /pub mod game;/);
  assert.match(files['src/game.rs'], /pub mod ui;/);
  assert.match(files['src/game/ui.rs'], /pub mod hud;/);
  assert.match(files['src/game/ui.rs'], /pub mod menu;/);
  assert.equal(rustModules([{ kind: 'script', target: 'src/game/ui/hud.rs' }]).files.has('src/game/ui/hud.rs'), true);
});

test('reserved module names are declared, not overwritten', () => {
  const files = rustScaffold({
    name: 'Reserved',
    units: [
      { kind: 'script', source: 'type.cpp', target: 'src/type_.rs' },
      { kind: 'script', source: 'lib.cpp', target: 'src/lib_.rs' },
    ],
  });
  assert.match(files['src/lib.rs'], /pub mod lib_;/);
  assert.match(files['src/lib.rs'], /pub mod type_;/);
});

const hasCargo = spawnSync('cargo', ['--version'], { stdio: 'ignore' }).status === 0;

test('the scaffold passes cargo check before any unit is written', { skip: hasCargo ? false : 'cargo not installed' }, async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'rp-rust-scaffold-'));
  for (const [rel, content] of Object.entries(rustScaffold(plan))) {
    const dest = path.join(dir, rel);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.writeFile(dest, content);
  }
  const r = spawnSync('cargo', ['check', '--quiet'], { cwd: dir, encoding: 'utf8', timeout: 120000 });
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
});
