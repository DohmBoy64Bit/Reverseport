// Rust is a language target, not an engine route: no scene graph, no reflection.
// This module owns the Rust-specific naming, target paths and the track table.
import path from 'node:path';
import { RPError, pascalCase } from './util.mjs';
import { closest } from './agent.mjs';

export const RUST_EDITION = '2024';

/** Tracks differ in crate dependencies, starter main and scene handling. */
export const RUST_TRACKS = {
  std: {
    id: 'std',
    title: 'Rust standard library',
    edition: RUST_EDITION,
    crateDependencies: {},
    sceneTarget: 'notes',
    mainTemplate: 'fn main() {}\n',
  },
  bevy: {
    id: 'bevy',
    title: 'Bevy',
    edition: RUST_EDITION,
    crateDependencies: { bevy: '0.17' },
    sceneTarget: 'src',
    mainTemplate: `use bevy::prelude::*;

fn main() {
    App::new()
        .add_plugins(DefaultPlugins)
        .run();
}
`,
  },
  wgpu: {
    id: 'wgpu',
    title: 'wgpu + winit',
    edition: RUST_EDITION,
    crateDependencies: { wgpu: '27', winit: '0.30', pollster: '0.4', bytemuck: '1', env_logger: '0.11' },
    sceneTarget: 'src',
    mainTemplate: `use winit::application::ApplicationHandler;
use winit::event::WindowEvent;
use winit::event_loop::{ActiveEventLoop, EventLoop};
use winit::window::{Window, WindowId};

struct App {
    window: Option<std::sync::Arc<Window>>,
}

impl ApplicationHandler for App {
    fn resumed(&mut self, event_loop: &ActiveEventLoop) {
        self.window = Some(std::sync::Arc::new(
            event_loop.create_window(Window::default_attributes()).expect("window"),
        ));
    }

    fn window_event(&mut self, event_loop: &ActiveEventLoop, _id: WindowId, event: WindowEvent) {
        if let WindowEvent::CloseRequested = event {
            event_loop.exit();
        }
    }
}

fn main() {
    let event_loop = EventLoop::new().expect("event loop");
    let mut app = App { window: None };
    event_loop.run_app(&mut app).expect("run");
}
`,
    extraFiles: {
      'src/gfx.rs': `// ReversePort scaffold for the wgpu surface. Replace the placeholder with the
// adapter, device and surface setup; keep the surface configured on resize.
//   let instance = wgpu::Instance::default();
//   let surface = instance.create_surface(window.clone())?;
//   let adapter = pollster::block_on(instance.request_adapter(&wgpu::RequestAdapterOptions::default()))?;
//   let (device, queue) = pollster::block_on(adapter.request_device(&wgpu::DeviceDescriptor::default()))?;
//   surface.configure(&device, &wgpu::SurfaceConfiguration { .. });
pub fn placeholder() {}
`,
    },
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
    if (ctx.rustTrack === 'bevy' || ctx.rustTrack === 'wgpu') return join('src', 'scenes', d.split('/').filter(Boolean).map(rustModuleName).join('/'), `${rustModuleName(base)}.rs`);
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
