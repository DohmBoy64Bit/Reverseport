// Rust-specific findings: a port can compile and still be hollow or lose timing.
// Kept separate from the engine-name parity tables, which do not know Rust.

const TODO_RE = /\b(todo!|unimplemented!)\s*\(|\bpanic!\s*\(\s*"TODO/gi;
const ALLOW_RE = /#!?\[allow\s*\(([^)]*)\)\]/g;
const UNSAFE_RE = /\bunsafe\s*\{/g;
const RNG_RE = /\b(thread_rng|rand::random|rand::rng)\b/g;
const SEED_RE = /\b(seed_from_u64|from_seed|StdRng|SmallRng|ChaCha\w*Rng)\b/g;
const DELTA_RE = /\b(dt|delta|fixed_dt|delta_time)\b/gi;
const MOTION_RE = /\b(position|velocity|speed|move|translate|rotate|accel\w*)\b/gi;
const INSTANT_RE = /\bInstant::now\s*\(|\.elapsed\s*\(\s*\)/g;

const count = (text, re) => (String(text ?? '').match(re) ?? []).length;

/** Findings for one Rust unit. Same shape as dormantFindings. */
export function rustFindings({ sourceText = '', targetText = '', track = 'std' } = {}) {
  const src = String(sourceText ?? '');
  const dst = String(targetText ?? '');
  const out = [];

  const todos = count(dst, TODO_RE);
  if (todos) out.push({ kind: 'todo-body', detail: `${todos} placeholder body/bodies (todo!, unimplemented! or panic!("TODO"))`, fix: 'implement the behaviour or mark the unit partial with notes' });

  const allows = count(dst, ALLOW_RE);
  if (allows) out.push({ kind: 'suppression', detail: `${allows} allow attribute(s) added in the port`, fix: 'remove the allow and fix the warning, or record why the code is unused' });

  if (count(dst, UNSAFE_RE) && !count(src, UNSAFE_RE)) out.push({ kind: 'unsafe-added', detail: 'the port introduces unsafe blocks the source did not need', fix: 'justify each unsafe block or replace it with safe code' });

  const rng = count(dst, RNG_RE);
  if (rng && !count(dst, SEED_RE)) out.push({ kind: 'rng-unseeded', detail: `${rng} unseeded random call(s)`, fix: 'use a seeded StdRng (seed_from_u64) when the source was deterministic' });

  const srcDelta = count(src, DELTA_RE) > 0 && count(src, MOTION_RE) > 0;
  const dstDelta = count(dst, DELTA_RE) > 0;
  if (srcDelta && !dstDelta && count(dst, INSTANT_RE)) out.push({ kind: 'delta-dropped', detail: 'the source scaled motion by delta; the port measures wall-clock time but has no delta parameter', fix: 'pass dt into update/fixed_update and multiply motion by it' });

  if (track === 'bevy') {
    for (const m of dst.matchAll(/\bfn\s+([a-z_][a-z0-9_]*)\s*\(([^)]*)\)/g)) {
      const [, name, args] = m;
      if (!/\b(Query|Res|ResMut|Commands|EventReader|EventWriter|Local|NonSend)\b/.test(args)) continue;
      const uses = (dst.match(new RegExp(`\\b${name}\\b`, 'g')) ?? []).length;
      if (uses < 2) out.push({ kind: 'system-unwired', name, detail: `system ${name} is defined but not added to the app`, fix: 'add it with app.add_systems(...), or remove it' });
    }
  }

  if (track === 'wgpu') {
    if (/\bsurface\b/i.test(dst) && !/surface\.configure\s*\(|configure\s*\(/.test(dst)) out.push({ kind: 'surface-unconfigured', detail: 'the surface is created but never configured', fix: 'call surface.configure(&device, &config) after creating the device and on resize' });
    if (/request_adapter\s*\(/.test(dst) && !/request_device\s*\(/.test(dst)) out.push({ kind: 'device-missing', detail: 'an adapter is requested but no device is created', fix: 'call adapter.request_device(...) and keep the device and queue' });
  }

  return out;
}
