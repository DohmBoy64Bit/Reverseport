import test from 'node:test';
import assert from 'node:assert/strict';
import { rustFindings } from '../src/rust-verify.mjs';

test('todo bodies, suppressions and unseeded RNG are findings', () => {
  const f = rustFindings({
    sourceText: 'void Update() { pos += speed * dt; rng(); }',
    targetText: 'pub fn update() { todo!() } #[allow(dead_code)] fn x() {} rand::random::<f32>();',
  });
  const kinds = f.map(x => x.kind);
  assert.ok(kinds.includes('todo-body'));
  assert.ok(kinds.includes('suppression'));
  assert.ok(kinds.includes('rng-unseeded'));
});

test('a clean rust body has no findings', () => {
  assert.equal(rustFindings({ sourceText: 'void Update() {}', targetText: 'pub fn update() {}' }).length, 0);
});

test('the port gains unsafe where the source had none', () => {
  const f = rustFindings({ sourceText: 'void Update() {}', targetText: 'pub fn update() { unsafe { do_it(); } }' });
  assert.ok(f.some(x => x.kind === 'unsafe-added'));
});
