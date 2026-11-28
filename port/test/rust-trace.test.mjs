import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { rustTraceHarness } from '../src/rust-trace.mjs';
import { traceHarness } from '../src/trace.mjs';

test('rust harness records the shared schema', () => {
  const h = rustTraceHarness({ track: 'std', ticks: 120, properties: ['position', 'health'] });
  assert.equal(h.fileName, 'ReversePortTrace.rs');
  assert.equal(h.engine, 'rust');
  assert.equal(h.track, 'std');
  assert.match(h.text, /pub enum TraceValue/);
  assert.match(h.text, /SplitMix64/);
  assert.match(h.text, /rust-std/);
  assert.match(h.text, /engine/);
  assert.match(h.text, /tickRate/);
});

test('port_trace dispatches rust', () => {
  const h = traceHarness({ engine: 'rust', track: 'std', ticks: 50, properties: ['position'] });
  assert.equal(h.engine, 'rust');
  assert.match(h.text, /Trace/);
});

const hasCargo = spawnSync('cargo', ['--version'], { stdio: 'ignore' }).status === 0;

test('the harness compiles and writes the trace json', { skip: hasCargo ? false : 'cargo not installed' }, async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'rp-rust-trace-'));
  await fs.mkdir(path.join(dir, 'src'), { recursive: true });
  await fs.writeFile(path.join(dir, 'Cargo.toml'), '[package]\nname = "trace_check"\nversion = "0.1.0"\nedition = "2024"\n');
  const h = rustTraceHarness({ track: 'std', ticks: 2, properties: ['position'] });
  await fs.writeFile(path.join(dir, 'src', 'reverse_port_trace.rs'), h.text);
  await fs.writeFile(path.join(dir, 'src', 'main.rs'), `mod reverse_port_trace;
use reverse_port_trace::{Trace, TraceValue};

fn main() {
    let mut trace = Trace::new("rust-std", 60, 12345, &["position"]);
    trace.tick(&[("position", TraceValue::Vec3([1.0, 2.0, 3.0]))]);
    trace.tick(&[("position", TraceValue::Vec3([4.0, 5.0, 6.0]))]);
    trace.finish().unwrap();
}
`);
  const r = spawnSync('cargo', ['run', '--quiet'], { cwd: dir, encoding: 'utf8', timeout: 120000 });
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
  const parsed = JSON.parse(await fs.readFile(path.join(dir, 'reverseport-trace.json'), 'utf8'));
  assert.equal(parsed.engine, 'rust-std');
  assert.equal(parsed.tickRate, 60);
  assert.equal(parsed.ticks.length, 2);
  assert.deepEqual(parsed.ticks[0].position, [1, 2, 3]);
});
