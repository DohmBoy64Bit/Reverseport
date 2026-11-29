# Design — Rust target for the ReversePort fork (Phase A + E)

Status: draft for approval
Date: 2026-11-28
Scope: Phase F (policy) + Phase A (Rust target) + Phase E (verification suite)
Later phases: D (dashboard + Pages), B (Bevy track), C (wgpu track)

This document is kept outside the fork for now. When the fork exists it moves to
`docs/superpowers/specs/2026-11-28-rust-target-design.md` and is committed there.

## Intent

ReversePort already accepts `to: "rust"`, but only as a file extension: files mirror
the source tree, there is no Cargo project, no Rust naming, no Rust API map and no
Rust-specific verification. The goal of this phase is to make Rust a route a
preservation project can actually use end to end:

```
recovered source (C++/C#/GDScript)  ->  plan  ->  agent writes Rust  ->  verify  ->  cargo check
```

The fork targets game preservation: unencrypted, legally obtained builds of games
whose publisher is gone or whose servers are off. Encrypted content, DRM,
licence checks and anti-cheat are out of scope.

## Goals

- `port_plan {source, to: "rust"}` creates a valid binary Cargo project and a plan
  whose units target idiomatic Rust paths.
- Header/implementation pairs merge into one Rust module instead of producing
  `Player.rs` and `Player_u014.rs`.
- The generated module tree compiles with `cargo check` before any ported code exists.
- `port_verify` understands Rust: missing functions, source-engine leftovers, stub
  bodies, silenced warnings, dropped fixed-step timing and unseeded RNG.
- `port_trace {action: "harness", engine: "rust"}` emits a dependency-free tracer that
  writes the same JSON schema the comparer already reads.
- Every claim above is covered by a fixture and an end-to-end test, including a
  golden snapshot of the full `port_status` + `port_verify` report.
- Existing engine routes (Godot, Unity, Unreal, three.js, Godot C#) are untouched in
  behaviour.

## Non-goals

- No encrypted pack, obfuscated metadata, DRM, licence or anti-cheat support.
- No automatic C++/C#/GDScript to Rust translation. The agent writes the code;
  `port_draft` stays GDScript to C#.
- No Bevy or wgpu behaviour in Phase A beyond a reserved track name.
- No scene conversion to Rust in Phase A. Scenes are exported as a neutral JSON
  spec so nothing is lost before Phase B.
- No hosted dashboard service. Phase D is static files plus an optional local server.
- No new runtime dependency in `port/`.

## Anti-goals

- A Rust port that compiles but is hollow, reported as done. Stubs, `todo!()` and
  unwired functions must surface in `port_verify`.
- A broad refactor of the five working engine routes before the Rust tests exist.
- Divergence from upstream layout: `port/` stays plain ESM `.mjs`, tests stay
  `node:test`, knowledge stays JSON.

## Constraints

- Fork of `laaielichter/Reverseport`, MIT. Keep the copyright notice and the REA
  notice from `LICENSE` and `THIRD_PARTY_NOTICES.md`.
- Follow existing conventions:
  - one concern per flat module under `port/src/` (`draft.mjs`, `trace.mjs`,
    `unity-anim.mjs` are the model), not a new nested package;
  - tests as `port/test/<topic>.test.mjs` with `node:test` and `assert/strict`;
  - fixtures as `port/test/fixtures/<name>/`;
  - API maps as `port/knowledge/maps/<from>-<to>.json`;
  - docs as `docs/<topic>.md`, linked from `docs/capabilities.md`.
- `plan.json` changes are additive only. Old plans must still load.
- Output stays outside the source tree; the source is read-only.
- No network at plan or verify time.

## Approaches considered

1. **Extend in place with flat Rust modules (chosen).** Add `rust.mjs`,
   `rust-scaffold.mjs`, `rust-verify.mjs`, `rust-trace.mjs`, and call them from the
   four existing seams (`targetPath`, `namingFor`, `scaffold`, `traceHarness`).
   Small review surface, matches `port/` conventions, keeps five engine routes
   stable.
2. **Global track registry.** Move every target behind `port/src/tracks/*.mjs`.
   Cleaner long-term, but touches ~59 target branches in `plan.mjs`, 4 scaffolds,
   scene dispatch and 50+ tests, with no user-visible gain and before Rust tests
   exist. Rejected for this phase; revisit after B and C if the tracks diverge.
3. **Sidecar package.** A second package that reads `plan.json`. Duplicates state,
   cannot fix naming, doubles CI. Rejected.

The chosen approach keeps a mini-registry inside `rust.mjs`
(`RUST_TRACKS`, `normRustTrack`), so Bevy and wgpu are additive later without a
global refactor.

## Phase F — preservation policy (land first)

Files:

- `PRESERVATION.md` (new, root): what the fork is for, what it will not do, the
  provenance rule, and the user's responsibility for rights.
- `RESPONSIBLE-USE.md` (edit): add a preservation paragraph. Keep the existing
  statement that encrypted content is reported and not opened; it remains true.
- `FORK.md` (new, root): what diverges from upstream and the phase roadmap.
- `README.md` (edit): one short paragraph pointing at `FORK.md` and `PRESERVATION.md`.

No tool contract changes. No new arguments.

## Phase A — Rust target

### A1. Naming and layout (`port/src/rust.mjs`)

Exports:

- `RUST_TRACKS = { std: {...} }` with `id`, `title`, `crateDependencies`,
  `edition`, `mainTemplate`. Bevy and wgpu entries are added in their phases.
- `normRustTrack(value)`: `std` default; unknown value errors with the available
  list and the closest match (same style as `normEngine`).
- `rustTargetPath(rel, kind, ctx)`: computes the target path.
- `rustModuleName(pathSegment)`: snake_case, with Rust keyword handling
  (`type` -> `type_`) and a leading-digit guard (`2d` -> `_2d`).
- `rustTypeName(base)`: PascalCase.
- `rustSceneSpec(tree, { name, source })`: engine-neutral scene JSON.
- `RUST_EDITION = "2024"`.

Target paths:

| Kind      | Target                                                                   |
| --------- | ------------------------------------------------------------------------ |
| script    | `src/<dir>/<snake_base>.rs` (a source `src/` segment is not duplicated)  |
| shader    | `ReversePort/Shaders/<dir>/<base>.md` in A; `assets/shaders/*.wgsl` in C |
| scene     | `ReversePort/Scenes/<dir>/<base>.scene.json`                             |
| resource  | `assets/data/<dir>/<base>.<ext>`                                         |
| asset     | `assets/<dir>/<basename>` (original filename kept)                       |
| config    | `ReversePort/Notes/<basename>.md`                                        |
| animation | `ReversePort/Notes/<basename>.md`                                        |

`namingFor()` gains a rust branch returning
`{ module, rule: "files and modules snake_case, types PascalCase, functions snake_case, constants SCREAMING_SNAKE", file }`.

### A2. Header/implementation merge (`plan.mjs`)

After units are created, before ordering:

- Group script units by `dirname + basenameWithoutExt`.
- If a `.h`/`.hpp` unit has a sibling `.cpp`/`.cc`/`.cxx` unit, the implementation
  unit is kept and the header is attached as `relatedSources: [rel]`; the header
  unit gets `action: "merge"`, `mergedInto: <impl id>`, `status: "skipped"`,
  `notes: "declarations merged into <target>"`.
- A header with no implementation stays a normal unit.
- `port_unit` includes `relatedSources[].text` (bounded by the existing
  `MAX_UNIT_SOURCE`) so the agent sees declarations and definitions together.
- `port_verify` ignores `merge` units but reports a header that was merged into a
  target that was never written.

This removes the `.h`/`.cpp` collision without changing the unit model for engines.

### A3. Cargo scaffold (`port/src/rust-scaffold.mjs`)

Wiring: `scaffold()` in `porters.mjs` keeps its current signature. `writeScaffold(plan)`
calls `rustScaffold(plan)` directly when `plan.to === "rust"` and merges the returned
map with the other scaffold files. This is the same pattern as the Unity scene
builder file, which is also added by `writeScaffold`, not by `scaffold()`.

`rustScaffold(plan)` returns `{ rel: content }`:

- `Cargo.toml`:
  - `[package] name = <crate_name>`, `version = "0.1.0"`, `edition = "2024"`;
  - `[dependencies]` from `RUST_TRACKS[track].crateDependencies` (empty for `std`);
  - crate name: snake_case of the project name, sanitized (`-` -> `_`, keyword
    guard).
- **Lib + bin crate**, so the module tree has a stable owner:
  - `src/lib.rs` holds the module tree (`pub mod engine; pub mod game; ...`) and is
    **reserved** — no unit ever targets it.
  - `src/main.rs` is `fn main() {}`. A ported `Main.cpp` targets `src/main.rs` and
    replaces it; that is correct, the ported entry point becomes the binary.
- **Placeholder modules.** For every child module declared in `lib.rs` or in a
  directory module, the scaffold writes that child's file if no unit already targets
  it, containing only `// ReversePort placeholder — replaced by <source path>`.
  Rust requires every declared `mod` to have a file (`E0583`), so this is what makes
  "the scaffold alone passes `cargo check`" true. Placeholders are **not units**;
  `port_verify` does not count them as written and the corresponding units stay
  pending. Once all units are written, no placeholder remains.
- One `<dir>.rs` per target directory containing `pub mod <child>;` lines.
- `.gitignore`: `/target` only (`Cargo.lock` is kept for a binary crate).
- `README.md`: build, run, verify commands and a pointer to `PORT-PLAN.md`.

The scaffold (with placeholders) must pass `cargo check` for the `std` track, with no
external crates and no network. `port_verify` reports a placeholder that survived
because its unit was never written.

### A4. Plan integration (`plan.mjs`, `tools.mjs`, `cli.mjs`)

- `planPort` accepts `rustTrack = "std"` and stores `plan.rustTrack`.
- Scene/animation/config units for rust use `action: "rebuild"`; the neutral scene spec
  is written at plan time by `writeScaffold` (it already has the plan and the units),
  so the tree is never lost.
- `CHECKLIST.rust` (and a `checklistFor(plan, kind)` helper) gives Rust-specific
  instructions: naming, `Result`/`Option`, no `unwrap()` on recoverable paths, mark
  unknowns with `PORT:`.
- Shader and resource units for Rust are `action: "rebuild"` notes, not code:
  shaders go to `ReversePort/Shaders/<dir>/<base>.md` with the source shader quoted
  and a `PORT:` list (WGSL translation arrives in Phase C), resources to
  `ReversePort/Notes/` unless they are plain data, which is copied under
  `assets/data/`. `checklistFor` gives the rebuild checklist, not the shader one
  (because `port_shader` has no Rust target yet).
- `port_plan` tool schema and the `plan` CLI command gain `rustTrack`
  (`--rust-track`), defaulting to `std`.
- `summary()` exposes `rustTrack`.

### A5. API maps (`port/knowledge/maps/`)

Ship two maps in A:

- `cpp-rust.json` — the preservation case (native source).
  Entries: `std::vector`/`std::string`/raw pointers/`new`/`delete`/`printf`/
  `memcpy`/`rand()`/`NULL`, each with a `to` hint and a `leftover` pattern that
  catches the construct in generated Rust.
- `godot-rust.json` — `Node`/`Node3D`/`_process`/`_physics_process`/`signal`/
  `$Path`/`preload`, with leftovers that catch `godot::` and `Node3D` in `.rs`.

`port_map {from: "cpp", to: "rust"}` and `port_unit` API hints work through the
existing `mapFor`/`apiHits` path. Unity to Rust is deferred to Phase B, where the
Bevy API map settles the target shape.

Source-language normalisation: `detectFrom()` counts `.h` files as `c-header`, so a
header-heavy project can report `from: "c-header"` and miss the `cpp->rust` map
entirely. When the target is Rust, `planPort` normalises `c`, `c-header` and `objc`
to `cpp` for `plan.from`, `plan.map` and `apiHits`/`leftovers`, and keeps the
original in `plan.sourceLanguage`. Other targets are unchanged. A header-heavy
fixture covers this.

### A6. Verification (`port/src/rust-verify.mjs`)

`rustFindings({ sourceText, targetText })` returns findings in the same shape as
`dormantFindings`, merged into `port_verify` warnings and counts:

- `todo!()`, `unimplemented!()`, `panic!("TODO")` used as a body placeholder.
- Newly added `#[allow(dead_code)]` / `#[allow(unused)]` / `#![allow(...)]`.
- `Instant::now()` used to compute a per-frame delta where the source uses a fixed
  step.
- `thread_rng`/`rand::random` without a seeded `StdRng`/`seed_from_u64`.
- Functions the source called that the port never calls (reuse the existing
  `dormantFindings` symbol comparison; Rust symbols already parse).
- `unsafe` blocks introduced where the source has none: warning, not failure.

Interaction with the existing checks:

- For units whose target is Rust, `port_verify` runs `rustFindings` and **skips
  `parityFindings`**. The shared behaviour tables are engine-name based (`Update`,
  `FixedUpdate`, `Tick`), so leaving them on would both misfire on idiomatic Rust and
  suppress the Rust-specific findings when a function happens to match an old name.
- `rustFindings` owns fixed-step/delta, RNG seeding and execution-order checks for
  Rust. The negative fixture expects the Rust finding, not the shared one.
- Shader and resource units on the Rust path are `action: "rebuild"` notes (see A4)
  and `port_verify` skips those kinds for Rust; there is no code parity to check.

`port_verify` reports `rust: { track, findings }` and counts them in the existing
totals, so `passed` reflects them.

### A7. Trace harness (`port/src/rust-trace.mjs`, wired from `trace.mjs`)

Rust has no reflection, so the harness cannot read named fields off an object the way
the Godot/Unity harnesses do. It exposes a small value API instead, and the port
wires it into its own fixed-step loop:

```rust
pub enum TraceValue { F64(f64), I64(i64), Bool(bool), Vec3([f64; 3]), Vec4([f64; 4]) }
pub struct Trace { /* label, tick_rate, properties, rows */ }
impl Trace {
    pub fn new(label: &str, tick_rate: u32, seed: u64, properties: &[&str]) -> Self;
    pub fn tick(&mut self, values: &[(&str, TraceValue)]);
    pub fn finish(&mut self) -> std::io::Result<()>;
}
```

- `rustTraceHarness({ track = "std", ticks = 300, properties = ["position"], file = "reverseport-trace.json" })`
  returns one dependency-free file, `ReversePortTrace.rs`, plus a header comment
  showing the wiring:
  `let mut trace = Trace::new("rust-std", 60, 12345, &["position"]);` … `trace.tick(&[("position", TraceValue::Vec3([p.x, p.y, p.z]))]);`
- JSON is written manually (no serde): `{ "engine": "rust-<track>", "tickRate": 60,
  "ticks": [{ "t": n, "<property>": number | [num] }] }`.
- A seeded `u64` PRNG (SplitMix64) is included so both sides can use the same seed;
  `Trace::new` takes the seed.
- `port_trace` gains a `track` argument (`std`, `bevy`, `wgpu`; default `std`) used
  only when `engine` is `rust`.
- The harness observes only the properties the game passes in `tick`. It is a
  recorder, not an introspector.
- Wiring point: `traceHarness` dispatch and its error message list gain `rust`;
  `TICK_RATE.rust = 60`. The comparer is unchanged.

The artifact is a module for the game's crate, not a `main.rs`: a ported `Main.cpp`
already owns `src/main.rs` in A3, and the tracer must not compete with it.

## Phase E — verification suite

### E1. Fixtures

`port/test/fixtures/rust-mini/`:

- `Engine/Math.h`, `Engine/Math.cpp` — header/impl pair;
- `Game/Player.h`, `Game/Player.cpp` — pair with an include dependency;
- `Game/Enemy.cpp` — depends on Math;
- `World/Terrain.cpp` — depends on Math;
- `Game/Type.cpp` — exercises the Rust keyword guard (`type_.rs`);
- `Main.cpp` — entry point;
- `Assets/icon.png` — 1x1 PNG for the asset target;
- `Assets/Notes.txt` — non-asset control.

`port/test/fixtures/rust-headers/` — a header-heavy C++ project (more `.h` lines
than `.cpp`) to prove the `c-header` -> `cpp` normalisation reaches the map.

### E2. Tests

- `port/test/rust-port.test.mjs`
  - plan creates `Cargo.toml`, `src/lib.rs`, `src/main.rs`, `src/game.rs`,
    `src/engine.rs`, `src/world.rs` and a placeholder for every declared child;
  - target paths are snake_case; `Type.cpp` -> `src/game/type_.rs`;
  - `Player.h` is merged into the `Player.cpp` unit (`relatedSources`);
  - the PNG lands under `assets/`;
  - the header-heavy fixture reports `from: "cpp"` and `map: "cpp->rust"`;
  - full loop: canned `.rs` files replace the placeholders -> `port_verify` passes;
  - negative cases: one leftover, one missing function, one `todo!()` body, one
    dropped fixed delta -> the Rust findings and `passed: false`, with no shared
    `parityFindings` output.
- `port/test/rust-scaffold.test.mjs`
  - module tree for nested directories; no duplicate `src/src`;
  - keyword and leading-digit names;
  - re-plan does not overwrite a ported file;
  - every `mod` declaration resolves to a file (no `E0583`).
- `port/test/rust-trace.test.mjs`
  - harness text contains the schema, the seeded PRNG and the wiring comment;
  - when `cargo` exists, write a temp crate containing the module plus a `main`
    that ticks twice, run it, and parse the produced JSON; skip cleanly when absent.
- `port/test/rust-golden.test.mjs`
  - full `port_status` + `port_verify` JSON compared to a checked-in golden after
    stripping `planId`, `output`, timestamps and absolute paths.
- `cargo check` gate inside `rust-port.test.mjs`: when `cargo --version` succeeds,
  scaffold into a temp dir and run `cargo check --quiet` **before any unit is
  written** (placeholders must compile), then again after the canned port. `std`
  only, so no network.

### E3. CI

No new workflow. Extend the existing `.github/workflows/port.yml`, which already
runs `node --test "port/test/*.test.mjs"` with no install on
ubuntu/macos/windows × Node 22/24:

- add `dtolnay/rust-toolchain@stable` after `actions/setup-node@v4`;
- keep the existing matrix (macOS included) and the existing test command;
- the cargo gate then runs on every leg; it still skips cleanly if a runner lacks
  `cargo`.

This avoids a second copy of the suite on overlapping legs.

### E4. Regression gate

- `npm run test:port` must stay green.
- No changes to engine golden outputs. If a shared helper must change, run the full
  port suite before and after and compare.

## Phase D — dashboard + GitHub Pages (next, sketched)

- `port/src/dashboard.mjs`: reads `plan.json` files and their `PORT-PLAN.md`,
  emits `index.html`, `plans/<id>.html`, `data.json` and `progress.svg` with inline
  CSS/JS, no dependencies.
- CLI: `reverseport dashboard --plans <dir> --out <dir> [--serve]`; `--serve` binds
  loopback only.
- Sanitize every plan-provided string (HTML escape, strip absolute paths).
- `.github/workflows/progress-pages.yml`: on push and daily schedule, generate into
  `_site/`, upload with `actions/upload-pages-artifact`, deploy with
  `actions/deploy-pages`.
- Data source: an exported/committed `ports/` folder in the port's repo, or the
  workspace path passed to the action. No secrets, no server.

## Phase B — Bevy track (sketch)

- `RUST_TRACKS.bevy`: pinned `bevy` dependency, `main.rs` with `App` and
  `DefaultPlugins`, fixed timestep, asset root.
- Scene spec -> `src/scenes/<name>.rs` builder modules (entities, transforms,
  components), not `.scn.ron` (avoids component registration).
- API maps `cpp-bevy.json`, `godot-bevy.json`.
- Verify: systems added to the app, plugins registered, no `todo!()`.
- Trace: the same Rust harness with a Bevy schedule hook.

## Phase C — wgpu track (sketch)

- `RUST_TRACKS.wgpu`: `wgpu`, `winit`, `pollster`, `bytemuck`, `env_logger`.
- Scaffold: window, surface, render pass, fixed-step loop, input state.
- Shader drafts to WGSL, marked `PORT:` for untranslatable intrinsics.
- API maps `cpp-wgpu.json`, `godot-wgpu.json`.
- Verify: surface reconfigure on resize, no engine leftovers, fixed step.
- Trace: same harness, `engine: "rust-wgpu"`.

## Risks and mitigations

- **Header merge changes unit counts.** Additive fields only; engine routes never
  see `.h`/`.cpp` pairs because their language is not Rust. Test both.
- **Module tree collisions.** Sanitize keywords and leading digits; test
  `Type.cpp`, `2D.cpp`, `mod.cpp`.
- **Cargo check requires a toolchain.** Gate and skip; std has no crates, so CI is
  deterministic.
- **Rust symbol parsing is regex-based.** It already handles `fn`, `struct`,
  `enum`, `trait`, `use`; verify does not try to type-check. `cargo check` is the
  build proof.
- **Golden tests are brittle.** Normalize ids, paths and timestamps; compare the
  rest exactly, and keep the fixture small.

## Acceptance criteria

1. `port_plan {source: rust-mini, to: "rust"}` returns a scaffold (`Cargo.toml`,
   `src/lib.rs`, `src/main.rs`, directory modules, placeholders) and a plan with
   snake_case targets, a merged header and an `assets/` copy.
2. The scaffold passes `cargo check` with the `std` track **before any unit is
   written**.
3. The full loop test passes and each negative fixture produces its warning.
4. `port_verify` reports Rust findings and `passed: false` for a hollow port.
5. `port_trace` emits a Rust harness that compiles, runs and writes the shared
   schema.
6. `npm run test:port` is green, with no engine golden changes.
7. `docs/rust.md`, `docs/capabilities.md`, `FORK.md`, `PRESERVATION.md` exist and
   are linked.
8. A header-heavy C++ project reports `from: "cpp"` and `map: "cpp->rust"`.

## Builder-check resolutions (my calls)

The reviewer raised six gaps; these are the calls, recorded so they can be checked
while reading:

1. **Module wiring.** `src/lib.rs` owns the module tree and is reserved;
   `src/main.rs` stays a replaceable entry point; the scaffold emits placeholder
   child files so every `mod` resolves and `cargo check` passes before units are
   written. Placeholders are not units and do not count as progress.
2. **Trace harness.** A dependency-free module with a `TraceValue` value API
   (`tick(&[(&str, TraceValue)])`), not reflection and not a second `main.rs`.
   `port_trace` takes `track` for Rust and passes it through.
3. **Behaviour checks.** Rust units use `rustFindings` and skip the shared
   `parityFindings` tables, which are engine-name based and would both misfire and
   mask the Rust checks.
4. **Source normalisation.** `c`, `c-header` and `objc` normalise to `cpp` for the
   Rust route only; `plan.sourceLanguage` keeps the original.
5. **Shader/resource units.** They become `rebuild` notes on the Rust route and
   `port_verify` skips them; `port_shader` stays engine-only until Phase C.
6. **CI.** Add the Rust toolchain to the existing `port.yml` matrix instead of
   creating a duplicate workflow.

## What is left to the builder

- Exact prose of `PRESERVATION.md`, `FORK.md` and `docs/rust.md`.
- The starter `main.rs` body (keep it minimal and non-hollow).
- Which C++ constructs the first `cpp-rust.json` covers beyond the listed ones.
- Whether `assets/data` is a copy or a decode step for resources.
- The exact normalization list for golden reports.
