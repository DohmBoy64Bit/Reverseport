# Rust

`port_plan { source, to: "rust" }` plans a port to a Cargo project. Rust is a
language target, not an engine: there is no scene graph and no reflection, so the
agent writes the code and the tooling supplies the layout, the API maps, the
scaffold and the checks.

This route is for preservation work: an unencrypted, lawfully obtained build whose
publisher or servers are gone. See [PRESERVATION.md](../PRESERVATION.md).

## What the plan creates

```
Cargo.toml
src/lib.rs            module tree (scaffold-owned)
src/main.rs           fn main(); a ported Main.cpp replaces it
src/<dir>.rs          pub mod <child>; for each directory
src/<dir>/<name>.rs   placeholder until the unit is ported
assets/...            copied assets
ReversePort/Scenes/   engine-neutral scene specs
ReversePort/Shaders/  shader rebuild notes (WGSL arrives with the wgpu track)
ReversePort/Notes/    config, animations and resources that need a rebuild note
PORT-PLAN.md
```

Rust layout rules:

- scripts become `src/<dir>/<snake_case>.rs`; a leading `src/` in the source tree is
  not duplicated;
- a `.h`/`.hpp` next to a `.cpp`/`.cc`/`.cxx` is folded into the implementation unit
  (`relatedSources`), so declarations and definitions are ported together and no
  `Player_u014.rs` appears;
- module names are snake_case; keywords (`type`, `mod`, `match`) and `lib` get a
  trailing `_`; a leading digit gets a leading `_`;
- assets keep their file names under `assets/`;
- scenes become neutral JSON specs on the `std` track; `bevy` and `wgpu` get a
  spawner module under `src/scenes/` (entities and transforms; geometry, materials
  and physics stay `PORT:` notes).

The scaffold is a lib + bin crate. `src/lib.rs` owns the `mod` tree and is never a
unit target. Placeholder child files make every declared `mod` resolvable, so
`cargo check` passes before any unit is written; a placeholder is not progress and
does not count in `port_verify`.

## Header-heavy C/C++ projects

`re_scan` counts `.h` files as `c-header`. When the target is Rust, `c`, `c-header`
and `objc` are normalised to `cpp` for the plan and the API map; `plan.sourceLanguage`
keeps the original. Without this, a header-heavy project would silently lose the
`cpp->rust` hints and leftover checks.

## API maps

- `cpp-rust.json`: `std::vector` → `Vec`, `std::string` → `String`, ownership,
  `new`/`delete`, `printf`, `memcpy`, `rand`, `NULL`, includes, casts.
- `godot-rust.json`: nodes → structs, signals → events, node paths → handles,
  lifecycle callbacks, `preload`, `queue_free`, and leftovers that catch `godot::`
  and Godot node types in generated Rust.

`port_map { from: "cpp", to: "rust" }` prints the full map. `port_unit` includes the
hits with line numbers.

## Verification

Rust units use `rustFindings`, not the engine-name behaviour tables:

- `todo!()`, `unimplemented!()`, `panic!("TODO")` used as a placeholder body;
- added `#[allow(dead_code)]` / `#[allow(unused)]` / `#![allow(...)]`;
- `unsafe` blocks the source did not need;
- `thread_rng` / `rand::random` without a seeded RNG;
- motion that used `delta` in the source but lost its delta parameter.

`port_verify` still runs the shared checks: missing output files, source-engine
leftovers, missing functions, markers, dormant bodies and unwired functions. A
`pub fn` is treated as API and is not reported as unwired.

Passing `port_verify` is not a build. Run `cargo check` (and `cargo build`) in the
output; the test suite runs `cargo check` on both the bare scaffold and a complete
ported fixture.

## Behaviour trace

```text
port_trace { action: "harness", engine: "rust", track: "std", properties: ["position", "health"] }
```

returns `ReversePortTrace.rs`, a dependency-free module with:

```rust
let mut trace = Trace::new("rust-std", 60, 12345, &["position"]);
trace.tick(&[("position", TraceValue::Vec3([p.x, p.y, p.z]))]);
trace.finish().unwrap();
```

It writes the same JSON schema as the other harnesses (`engine`, `tickRate`,
`ticks`), with a SplitMix64 PRNG so both sides can use the same seed. The comparer
is unchanged. Wire it into the fixed-step loop, not the variable frame update.

## Tracks

`port_plan` takes `rustTrack` (default `std`):

- `std` — no engine; the agent chooses the architecture. Scenes become neutral
  JSON specs.
- `bevy` — a Bevy app scaffold (`App::new().add_plugins(DefaultPlugins)`), scene
  spawner modules under `src/scenes/`, ECS API maps and system-wiring checks.
- `wgpu` — a winit/wgpu scaffold, a `src/gfx.rs` surface placeholder, WGSL shader
  notes and surface/device checks.

`port_scene` writes the spawner: Bevy gets `commands.spawn` entities with transforms
and parent links; wgpu gets a plain `SceneNode` tree. Neither generates meshes,
materials or physics.

Bevy and wgpu pull crates from crates.io; the Rust test suite only runs `cargo check`
for the dependency-free `std` track.

## Limits

- No automatic C++/C#/GDScript → Rust translation. `port_draft` stays GDScript → C#.
- No encrypted packs, DRM, licence checks or anti-cheat. See
  [PRESERVATION.md](../PRESERVATION.md).
- Scene, animation, shader and config units are rebuild notes on the `std` track;
  on `bevy` and `wgpu` the scene unit becomes a spawner skeleton.
- Rust symbol extraction is regex-based; `cargo check` is the build proof.
