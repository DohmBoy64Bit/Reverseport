import test from 'node:test';
import assert from 'node:assert/strict';
import { rustModuleName, rustTypeName, rustCrateName, rustTargetPath, normRustTrack, rustSourceLanguage } from '../src/rust.mjs';

test('module names are snake_case and Rust-safe', () => {
  assert.equal(rustModuleName('PlayerController'), 'player_controller');
  assert.equal(rustModuleName('Type'), 'type_');
  assert.equal(rustModuleName('2D'), '_2_d');
  assert.equal(rustModuleName('lib'), 'lib_');
  assert.equal(rustModuleName('main'), 'main');
});

test('type and crate names', () => {
  assert.equal(rustTypeName('player_controller'), 'PlayerController');
  assert.equal(rustCrateName('My Game-2'), 'my_game_2');
  assert.equal(rustCrateName('2D Game'), '_2_d_game');
});

test('target paths', () => {
  const ctx = { to: 'rust', from: 'cpp', sourceRoot: '', module: 'Game' };
  assert.equal(rustTargetPath('Game/Player.cpp', 'script', ctx), 'src/game/player.rs');
  assert.equal(rustTargetPath('src/Game/Player.cpp', 'script', ctx), 'src/game/player.rs');
  assert.equal(rustTargetPath('Assets/icon.png', 'asset', ctx), 'assets/icon.png');
  assert.equal(rustTargetPath('Scenes/Main.tscn', 'scene', ctx), 'ReversePort/Scenes/Main.scene.json');
  assert.equal(rustTargetPath('Game/Main.cpp', 'script', ctx), 'src/game/main.rs');
});

test('source language normalisation for the rust route', () => {
  assert.equal(rustSourceLanguage('c'), 'cpp');
  assert.equal(rustSourceLanguage('c-header'), 'cpp');
  assert.equal(rustSourceLanguage('objc'), 'cpp');
  assert.equal(rustSourceLanguage('csharp'), 'csharp');
});

test('unknown track is rejected', () => {
  assert.equal(normRustTrack(undefined), 'std');
  assert.equal(normRustTrack('STD'), 'std');
  assert.throws(() => normRustTrack('unity'), /std/);
});
