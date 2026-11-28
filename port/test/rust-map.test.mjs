import test from 'node:test';
import assert from 'node:assert/strict';
import { portMapTool, apiHits, leftovers } from '../src/knowledge.mjs';

test('cpp->rust map gives hints and catches leftovers', () => {
  const map = portMapTool({ from: 'cpp', to: 'rust' });
  assert.equal(map.from, 'cpp');
  assert.equal(map.to, 'rust');
  assert.ok(map.entries.length >= 8);
  const hits = apiHits('std::vector<int> v; v.push_back(1);', 'cpp', 'rust');
  assert.ok(hits.some(h => /Vec/.test(h.to)));
  assert.equal(leftovers('let v: Vec<i32> = Vec::new();', 'cpp', 'rust').length, 0);
  assert.ok(leftovers('std::vector<int> v;', 'cpp', 'rust').length >= 1);
});

test('godot->rust map catches engine names in rust output', () => {
  assert.ok(portMapTool({ from: 'godot', to: 'rust' }).entries.length >= 8);
  assert.ok(apiHits('extends Node3D\nfunc _physics_process(delta):\n', 'godot', 'rust').length >= 2);
  assert.ok(leftovers('fn update() { let n = godot::Node3D; }', 'godot', 'rust').length >= 1);
});
