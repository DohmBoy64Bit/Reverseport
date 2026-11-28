// Rust is a language target, not an engine route: no scene graph, no reflection.
// This module owns the Rust-specific naming, target paths and the track table.
import path from 'node:path';
import { RPError, pascalCase } from './util.mjs';
import { closest } from './agent.mjs';

export const RUST_EDITION = '2024';

/** Tracks differ in crate dependencies, starter main and (later) scene/API mapping. */
export const RUST_TRACKS = {
  std: {
    id: 'std',
    title: 'Rust standard library',
    edition: RUST_EDITION,
    crateDependencies: {},
    mainTemplate: 'fn main() {}\n',
  },
};

export const RUST_TRACK_IDS = Object.keys(RUST_TRACKS);

export function normRustTrack(value) {
  const id = String(value ?? 'std').trim().toLowerCase();
  if (RUST_TRACKS[id]) return id;
  const near = closest(id, RUST_TRACK_IDS, 3);
  throw new RPError('INVALID_ARGUMENT', `Unknown Rust track "${value}".${near ? ` Did you mean "${near}"?` : ''} Available: ${RUST_TRACK_IDS.join(', ')}.`);
}

// Keywords, plus names Cargo reserves for crate roots.
const RUST_KEYWORDS = new Set([
  'as', 'break', 'const', 'continue', 'crate', 'dyn', 'else', 'enum', 'extern', 'false', 'fn', 'for', 'if',
  'impl', 'in', 'let', 'loop', 'match', 'mod', 'move', 'mut', 'pub', 'ref', 'return', 'self', 'Self', 'static',
  'struct', 'super', 'trait', 'true', 'type', 'unsafe', 'use', 'where', 'while', 'async', 'await', 'try',
  'abstract', 'become', 'box', 'do', 'final', 'macro', 'override', 'priv', 'typeof', 'unsized', 'virtual', 'yield',
  // module names that would collide with the crate root
  'lib',
]);

const toSnake = s => String(s)
  .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
  .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
  .replace(/[^A-Za-z0-9]+/g, '_')
  .toLowerCase()
  .replace(/_+/g, '_')
  .replace(/^_|_$/g, '');

/** A Rust module (and file stem) for one path segment. */
export function rustModuleName(segment) {
  const snake = toSnake(segment) || 'module';
  const prefixed = /^[0-9]/.test(snake) ? `_${snake}` : snake;
  return RUST_KEYWORDS.has(prefixed) ? `${prefixed}_` : prefixed;
}

export const rustTypeName = base => pascalCase(base);

/** A valid Cargo package name (and lib crate identifier). */
export function rustCrateName(name) {
  const snake = toSnake(name) || 'ported_game';
  const prefixed = /^[0-9]/.test(snake) ? `_${snake}` : snake;
  return RUST_KEYWORDS.has(prefixed) || prefixed === 'test' ? `${prefixed}_game` : prefixed;
}

const stripPrefix = (dir, re) => dir.replace(re, '');
const join = (...parts) => parts.filter(Boolean).join('/');

/**
 * Where one source file goes in a Rust project. Returns null for kinds the Rust
 * route does not place (the caller then falls back to a notes file).
 */
export function rustTargetPath(rel, kind, ctx = {}) {
  let p = String(rel).replace(/\\/g, '/');
  const sourceRoot = ctx.sourceRoot ? String(ctx.sourceRoot).replace(/\\/g, '/') : '';
  if (sourceRoot && p.startsWith(`${sourceRoot}/`)) p = p.slice(sourceRoot.length + 1);
  if (ctx.from === 'unity') p = p.replace(/^Assets\//, '');
  const dir = path.posix.dirname(p) === '.' ? '' : path.posix.dirname(p);
  const base = path.posix.basename(p).replace(/\.[^.]+$/, '');
  const ext = path.posix.extname(p);

  if (kind === 'script') {
    const d = stripPrefix(dir, /^src(\/|$)/).split('/').filter(Boolean).map(rustModuleName).join('/');
    return join('src', d, `${rustModuleName(base)}.rs`);
  }
  if (kind === 'asset') {
    const d = stripPrefix(dir, /^Assets(\/|$)/);
    return join('assets', d, path.posix.basename(p));
  }
  if (kind === 'resource') {
    const d = stripPrefix(dir, /^Assets(\/|$)/);
    return join('assets', 'data', d, `${base}${ext || '.json'}`);
  }
  if (kind === 'shader') {
    const d = stripPrefix(dir, /^Shaders(\/|$)/);
    return join('ReversePort', 'Shaders', d, `${base}.md`);
  }
  if (kind === 'scene') {
    const d = stripPrefix(dir, /^(Scenes|Prefabs)(\/|$)/);
    return join('ReversePort', 'Scenes', d, `${base}.scene.json`);
  }
  if (kind === 'config' || kind === 'animation') return join('ReversePort', 'Notes', `${path.posix.basename(p)}.md`);
  return null;
}

/** `.h` files dominate header-heavy projects; the Rust route reads them as C++. */
export function rustSourceLanguage(from) {
  const id = String(from ?? '').toLowerCase();
  return ['c', 'c-header', 'objc'].includes(id) ? 'cpp' : id;
}
