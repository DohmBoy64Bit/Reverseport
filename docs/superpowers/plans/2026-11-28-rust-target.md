# Rust Target Implementation Plan (Phases F, A, E)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make `port_plan {to: "rust"}` produce a compiling Cargo project and a Rust-aware, verified port workflow, with a preservation policy.

**Architecture:** Extend the existing `port/` engine in place. New flat modules `rust.mjs`, `rust-scaffold.mjs`, `rust-verify.mjs`, `rust-trace.mjs` plug into the four existing seams (`targetPath`, `namingFor`, `writeScaffold`, `traceHarness`). No global track registry, no new runtime dependency.

**Tech Stack:** Node.js ESM, `node:test`, plain JSON knowledge maps, Rust/Cargo for the generated project.

**Spec:** `docs/superpowers/specs/2026-11-28-rust-target-design.md`

## Global Constraints

- Fork stays MIT; keep upstream copyright and REA notices.
- `port/` is plain `.mjs`; tests are `node --test "port/test/*.test.mjs"` with `node:test` and `assert/strict`.
- No encrypted content, DRM, licence-check, anti-cheat or code-signing bypass.
- No new runtime dependency in `port/`.
- `plan.json` changes are additive; old plans must load.
- Source projects are read-only; output is a separate folder.
- Rust target default: track `std`, edition `2024`, tick rate 60.
- Every generated `mod` declaration must resolve to a file.
- Existing engine routes keep their behaviour and golden outputs.

## Review Focus

- A header-heavy C++ project (`from: "c-header"`) must still use the `cpp->rust` map.
- A source tree that already has a `src/` directory must not produce `src/src/`.
- Rust keyword and leading-digit file names (`type.cpp`, `2d.cpp`) must produce valid modules.
- A ported `Main.cpp` replacing `src/main.rs` must not destroy the module tree.
- A partially written port must fail `port_verify`; placeholders are never progress.

---

### Task 1: Preservation policy and fork docs (Phase F)

**Files:**

- Create: `PRESERVATION.md`
- Create: `FORK.md`
- Modify: `RESPONSIBLE-USE.md`
- Modify: `README.md` (one paragraph after the intro)
- Test: `port/test/fork-docs.test.mjs`

**Interfaces:**

- Produces: root docs only; no code interface.

- [ ] **Step 1: Write the failing test**

```js
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

test("preservation policy and fork docs exist and are linked", async () => {
  const read = (f) => fs.readFile(path.join(ROOT, f), "utf8");
  const preservation = await read("PRESERVATION.md");
  const fork = await read("FORK.md");
  const responsible = await read("RESPONSIBLE-USE.md");
  const readme = await read("README.md");
  assert.match(preservation, /encrypted/i);
  assert.match(preservation, /abandon/i);
  assert.match(fork, /Rust target/i);
  assert.match(responsible, /preservation/i);
  assert.match(readme, /PRESERVATION\.md/);
  assert.match(readme, /FORK\.md/);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `node --test port/test/fork-docs.test.mjs`
Expected: FAIL with `ENOENT` for `PRESERVATION.md`.

- [ ] **Step 3: Write `PRESERVATION.md`**

Sections: purpose (unencrypted, lawfully obtained builds; defunct publishers; dead servers), allowed work (porting, asset extraction from unencrypted packs, protocol reimplementation, save migration), out of scope (encrypted packs, DRM, licence checks, anti-cheat, code signing), provenance rule (record source, version, hashes, rights), user responsibility.

- [ ] **Step 4: Write `FORK.md`**

Sections: what this fork adds (Rust target, Bevy track, wgpu track, dashboard, verification), phase roadmap F→A+E→D→B→C, divergence policy (upstream engine routes unchanged), licence.

- [ ] **Step 5: Edit `RESPONSIBLE-USE.md` and `README.md`**

Add the preservation paragraph to `RESPONSIBLE-USE.md`; add one paragraph to `README.md` linking `FORK.md` and `PRESERVATION.md`.

- [ ] **Step 6: Run the test and the port suite**

Run: `node --test port/test/fork-docs.test.mjs`
Expected: PASS.
Run: `npm run test:port`
Expected: all pass.

- [ ] **Step 7: Commit**

```bash
git add PRESERVATION.md FORK.md RESPONSIBLE-USE.md README.md port/test/fork-docs.test.mjs
git commit -m "docs: preservation policy and fork scope"
```

---

### Task 2: Rust naming and target paths

**Files:**

- Create: `port/src/rust.mjs`
- Test: `port/test/rust-naming.test.mjs`

**Interfaces:**

- Produces:
  - `RUST_TRACKS` (`Record<"std", { id, title, edition, crateDependencies, mainTemplate }>`)
  - `normRustTrack(value: unknown): "std"` (throws `RPError` on unknown)
  - `rustModuleName(segment: string): string`
  - `rustTypeName(base: string): string`
  - `rustCrateName(name: string): string`
  - `rustTargetPath(rel: string, kind: string, ctx: { to, from, sourceRoot, module }): string | null`
  - `RUST_EDITION = "2024"`

- [ ] **Step 1: Write the failing test**

```js
import test from "node:test";
import assert from "node:assert/strict";
import {
  rustModuleName,
  rustTypeName,
  rustCrateName,
  rustTargetPath,
  normRustTrack,
} from "../src/rust.mjs";

test("module names are snake_case and Rust-safe", () => {
  assert.equal(rustModuleName("PlayerController"), "player_controller");
  assert.equal(rustModuleName("Type"), "type_");
  assert.equal(rustModuleName("2D"), "_2d");
  assert.equal(rustModuleName("lib"), "lib_");
});

test("type and crate names", () => {
  assert.equal(rustTypeName("player_controller"), "PlayerController");
  assert.equal(rustCrateName("My Game-2"), "my_game_2");
});

test("target paths", () => {
  const ctx = { to: "rust", from: "cpp", sourceRoot: "", module: "Game" };
  assert.equal(
    rustTargetPath("Game/Player.cpp", "script", ctx),
    "src/game/player.rs",
  );
  assert.equal(
    rustTargetPath("src/Game/Player.cpp", "script", ctx),
    "src/game/player.rs",
  );
  assert.equal(
    rustTargetPath("Assets/icon.png", "asset", ctx),
    "assets/Assets/icon.png",
  );
  assert.equal(
    rustTargetPath("Scenes/Main.tscn", "scene", ctx),
    "ReversePort/Scenes/Scenes/Main.scene.json",
  );
});

test("unknown track is rejected", () => {
  assert.equal(normRustTrack(undefined), "std");
  assert.throws(() => normRustTrack("unity"), /std/);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `node --test port/test/rust-naming.test.mjs`
Expected: FAIL, cannot find `../src/rust.mjs`.

- [ ] **Step 3: Implement `port/src/rust.mjs`**

Keyword set: `as break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while async await try abstract become box do final macro override priv typeof unsized virtual yield`. `lib` and `main` are reserved module names. Leading digit gets `_`. `rustCrateName` snake_cases and strips non-alphanumerics.

- [ ] **Step 4: Run the test**

Run: `node --test port/test/rust-naming.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add port/src/rust.mjs port/test/rust-naming.test.mjs
git commit -m "feat(rust): naming, track and target paths"
```

---

### Task 3: Plan integration

**Files:**

- Modify: `port/src/plan.mjs` (`planPort`, `targetPath` caller, `namingFor`, `CHECKLIST`, `summary`)
- Modify: `port/src/tools.mjs` (`port_plan` schema)
- Create: `port/test/fixtures/rust-mini/...`
- Test: `port/test/rust-plan.test.mjs`

**Interfaces:**

- Consumes: Task 2's `normRustTrack`, `rustTargetPath`, `rustTypeName`.
- Produces: `plan.rustTrack`, `plan.sourceLanguage`, unit target paths/actions, `CHECKLIST.rust`.

- [ ] **Step 1: Write the fixture**

`.cpp`/`.h` sources for `Engine/Math`, `Game/Player`, `Game/Enemy`, `Game/Type`, `World/Terrain`, `Main.cpp`, plus `Assets/icon.png` and `Assets/Notes.txt`.

- [ ] **Step 2: Write the failing test**

```js
test("rust plan uses idiomatic targets and actions", async () => {
  const plan = await callTool("port_plan", {
    source: FIXTURE,
    to: "rust",
    output: out,
  });
  assert.equal(plan.to, "rust");
  assert.equal(plan.rustTrack, "std");
  assert.equal(plan.map, "cpp->rust");
  const units = (await callTool("port_status", { planId: plan.planId })).units; // see note
  // read plan.json from the workspace instead:
  const stored = JSON.parse(
    await fs.readFile(
      path.join(home, "ports", plan.planId, "plan.json"),
      "utf8",
    ),
  );
  const by = Object.fromEntries(stored.units.map((u) => [u.source, u]));
  assert.equal(by["Game/Player.cpp"].target, "src/game/player.rs");
  assert.equal(by["Game/Type.cpp"].target, "src/game/type_.rs");
  assert.equal(by["Assets/icon.png"].target, "assets/Assets/icon.png");
  assert.equal(by["Assets/icon.png"].action, "copy");
  assert.equal(by["World/Terrain.cpp"].action, "translate");
});
```

(Use the stored `plan.json`; `port_status` does not return units.)

- [ ] **Step 3: Run it to verify it fails**

Run: `node --test port/test/rust-plan.test.mjs`
Expected: FAIL — `plan.rustTrack` undefined, targets mirror the source.

- [ ] **Step 4: Implement**

- `planPort` accepts `rustTrack = 'std'`; validate with `normRustTrack` only when `target === 'rust'`; store `plan.rustTrack`.
- `targetPath` delegates to `rustTargetPath` when `to === 'rust'`.
- `namingFor` rust branch returns `{ module, rule, file }`.
- Action: shader/resource/animation/config → `rebuild` for rust; scene → `rebuild`; asset → `copy`.
- `CHECKLIST.rust` and `checklistFor(plan, kind)`.
- `summary()` includes `rustTrack`.
- `tools.mjs` `port_plan` schema adds `rustTrack: str('Rust track: std (default).')`.

- [ ] **Step 5: Run the test**

Run: `node --test port/test/rust-plan.test.mjs`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add port/src/plan.mjs port/src/tools.mjs port/test/fixtures/rust-mini port/test/rust-plan.test.mjs
git commit -m "feat(rust): plan targets, actions and track"
```

---

### Task 4: Header/implementation merge

**Files:**

- Modify: `port/src/plan.mjs` (unit assembly, `portUnit`, `portVerify`)
- Test: `port/test/rust-plan.test.mjs`

**Interfaces:**

- Produces: impl unit `relatedSources: string[]`; header unit `action: "merge"`, `mergedInto: string`, `status: "skipped"`.

- [ ] **Step 1: Add the failing test**

```js
test("a header merges into its implementation unit", async () => {
  const stored = await planFor("rust-mini");
  const header = stored.units.find((u) => u.source === "Game/Player.h");
  const impl = stored.units.find((u) => u.source === "Game/Player.cpp");
  assert.equal(header.action, "merge");
  assert.equal(header.status, "skipped");
  assert.equal(header.mergedInto, impl.id);
  assert.deepEqual(impl.relatedSources, ["Game/Player.h"]);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `node --test port/test/rust-plan.test.mjs`
Expected: FAIL — `header.action` is `translate`.

- [ ] **Step 3: Implement**

- After units are built and before sorting, pair `.h`/`.hpp` with sibling `.cpp`/`.cc`/`.cxx` under the same directory and basename (only when `target === 'rust'`).
- Header: `action = 'merge'`, `mergedInto = implUnit` (store the source for later), `status = 'skipped'`.
- Impl: `relatedSources = [header.source]`.
- After ids exist, set `mergedInto` to the impl id and remap dependency edges that pointed at the header to the impl id.
- `portUnit` returns `relatedSources: [{ source, text }]` for the impl (bounded by `MAX_UNIT_SOURCE`).

- [ ] **Step 4: Run the test**

Run: `node --test port/test/rust-plan.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add port/src/plan.mjs port/test/rust-plan.test.mjs
git commit -m "feat(rust): merge headers into implementation units"
```

---

### Task 5: C/C++ source normalisation

**Files:**

- Modify: `port/src/plan.mjs` (`planPort` detection)
- Create: `port/test/fixtures/rust-headers/...`
- Test: `port/test/rust-plan.test.mjs`

**Interfaces:**

- Produces: `rustSourceLanguage(from: string): string` in `rust.mjs`; `plan.sourceLanguage`.

- [ ] **Step 1: Add the fixture and failing test**

Header-heavy fixture. Assert `plan.from === 'cpp'`, `plan.map === 'cpp->rust'`, `plan.sourceLanguage === 'c-header'`.

- [ ] **Step 2: Run it to verify it fails**

Run: `node --test port/test/rust-plan.test.mjs`
Expected: FAIL — `plan.from` is `c-header`, `plan.map` is null.

- [ ] **Step 3: Implement**

`rustSourceLanguage` maps `c`, `c-header`, `objc` to `cpp`; everything else unchanged. Apply only when `target === 'rust'`, after `detectFrom`, before `ctx` and `plan` are built. Store the original as `plan.sourceLanguage`.

- [ ] **Step 4: Run the test**

Run: `node --test port/test/rust-plan.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add port/src/plan.mjs port/src/rust.mjs port/test/fixtures/rust-headers port/test/rust-plan.test.mjs
git commit -m "feat(rust): normalise C sources to cpp for the rust route"
```

---

### Task 6: Cargo scaffold

**Files:**

- Create: `port/src/rust-scaffold.mjs`
- Modify: `port/src/plan.mjs` (`writeScaffold`)
- Test: `port/test/rust-scaffold.test.mjs`

**Interfaces:**

- Produces: `rustScaffold(plan): Record<string, string>`; files `Cargo.toml`, `src/lib.rs`, `src/main.rs`, `<dir>.rs`, placeholder modules, `.gitignore`, `README.md`.

- [ ] **Step 1: Write the failing test**

```js
test("scaffold declares a resolvable module tree", async () => {
  const files = rustScaffold(planFixture);
  assert.match(files["Cargo.toml"], /edition = "2024"/);
  assert.match(files["src/lib.rs"], /pub mod game;/);
  assert.ok(files["src/game.rs"]);
  assert.ok(files["src/game/player.rs"]); // placeholder
  assert.match(files["src/main.rs"], /fn main\(\)/);
});

test("reserved names are sanitised", () => {
  const files = rustScaffold(planWith(["src/type.rs", "src/lib.rs"]));
  assert.ok(files["src/type_.rs"]);
  assert.ok(files["src/lib_.rs"]);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `node --test port/test/rust-scaffold.test.mjs`
Expected: FAIL, cannot find `../src/rust-scaffold.mjs`.

- [ ] **Step 3: Implement**

Build a tree from unit targets under `src/` (excluding `src/main.rs` and `src/lib.rs`). Emit `src/lib.rs` with `pub mod <top>;`; emit `<dir>.rs` with `pub mod <child>;`; emit a placeholder for every declared child not already a unit target. `Cargo.toml` deps from `RUST_TRACKS[track].crateDependencies`. `writeScaffold` merges `rustScaffold(plan)` when `plan.to === 'rust'`.

- [ ] **Step 4: Run the test**

Run: `node --test port/test/rust-scaffold.test.mjs`
Expected: PASS.

- [ ] **Step 5: Add the cargo gate**

In the same test file, when `cargo --version` succeeds, write the scaffold to a temp dir and run `cargo check --quiet`; assert exit 0. Skip with `t.skip()` when cargo is absent.

- [ ] **Step 6: Run again**

Run: `node --test port/test/rust-scaffold.test.mjs`
Expected: PASS (or skip message).

- [ ] **Step 7: Commit**

```bash
git add port/src/rust-scaffold.mjs port/src/plan.mjs port/test/rust-scaffold.test.mjs
git commit -m "feat(rust): cargo scaffold with a resolvable module tree"
```

---

### Task 7: API maps

**Files:**

- Create: `port/knowledge/maps/cpp-rust.json`
- Create: `port/knowledge/maps/godot-rust.json`
- Test: `port/test/rust-map.test.mjs`

**Interfaces:**

- Consumes: existing `mapFor`, `apiHits`, `leftovers`.
- Produces: map entries with `id`, `pattern`, `to`, optional `leftover`.

- [ ] **Step 1: Write the failing test**

```js
test("cpp->rust map gives hints and catches leftovers", () => {
  const map = portMapTool({ from: "cpp", to: "rust" });
  assert.equal(map.from, "cpp");
  assert.ok(map.entries.length >= 8);
  const hits = apiHits("std::vector<int> v; v.push_back(1);", "cpp", "rust");
  assert.ok(hits.some((h) => /Vec/.test(h.to)));
  const left = leftovers("let v: Vec<i32> = Vec::new();", "cpp", "rust");
  assert.equal(left.length, 0);
  const bad = leftovers("std::vector<int> v;", "cpp", "rust");
  assert.ok(bad.length >= 1);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `node --test port/test/rust-map.test.mjs`
Expected: FAIL — no map.

- [ ] **Step 3: Write the maps**

`cpp-rust.json`: `from: "cpp"`, `to: "rust"`, entries for `std::vector`, `std::string`, `new`/`delete`, raw pointer declarations, `printf`, `memcpy`, `rand()`, `NULL`. `godot-rust.json`: `Node3D`, `_process`, `_physics_process`, `signal`, `$Path`, `preload`, `godot::`.

- [ ] **Step 4: Run the test**

Run: `node --test port/test/rust-map.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add port/knowledge/maps/cpp-rust.json port/knowledge/maps/godot-rust.json port/test/rust-map.test.mjs
git commit -m "feat(rust): cpp and godot API maps"
```

---

### Task 8: Rust verification

**Files:**

- Create: `port/src/rust-verify.mjs`
- Modify: `port/src/plan.mjs` (`portVerify`)
- Test: `port/test/rust-verify.test.mjs`

**Interfaces:**

- Produces: `rustFindings({ sourceText, targetText }): Array<{ kind, name?, detail, fix? }>`.

- [ ] **Step 1: Write the failing test**

```js
test("todo bodies, suppressions and unseeded RNG are findings", () => {
  const f = rustFindings({
    sourceText: "void Update() { pos += speed * dt; rng(); }",
    targetText:
      "pub fn update() { todo!() } #[allow(dead_code)] fn x() {} rand::random::<f32>();",
  });
  const kinds = f.map((x) => x.kind);
  assert.ok(kinds.includes("todo-body"));
  assert.ok(kinds.includes("suppression"));
  assert.ok(kinds.includes("rng-unseeded"));
});

test("a clean rust body has no findings", () => {
  assert.equal(
    rustFindings({
      sourceText: "void Update() {}",
      targetText: "pub fn update() {}",
    }).length,
    0,
  );
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `node --test port/test/rust-verify.test.mjs`
Expected: FAIL, cannot find `../src/rust-verify.mjs`.

- [ ] **Step 3: Implement**

Rules: `todo!`/`unimplemented!`/`panic!("TODO")`; added `#[allow(dead_code|unused)]`/`#![allow`; `Instant::now()` in a delta context; `thread_rng`/`rand::random` without `seed_from_u64`/`StdRng`; `unsafe {` when the source has none. Merge into `portVerify` for Rust units and skip `parityFindings` there. Add the counts to the existing totals.

- [ ] **Step 4: Run the test**

Run: `node --test port/test/rust-verify.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add port/src/rust-verify.mjs port/src/plan.mjs port/test/rust-verify.test.mjs
git commit -m "feat(rust): rust-specific verification findings"
```

---

### Task 9: Rust trace harness

**Files:**

- Create: `port/src/rust-trace.mjs`
- Modify: `port/src/trace.mjs` (dispatch, `TICK_RATE`)
- Modify: `port/src/tools.mjs` (`port_trace` engine enum and `track`)
- Test: `port/test/rust-trace.test.mjs`

**Interfaces:**

- Produces: `rustTraceHarness({ track, ticks, properties, file })` returning `{ engine, fileName, text, where, ... }`.

- [ ] **Step 1: Write the failing test**

```js
test("rust harness records the shared schema", () => {
  const h = rustTraceHarness({
    track: "std",
    ticks: 120,
    properties: ["position", "health"],
  });
  assert.equal(h.fileName, "ReversePortTrace.rs");
  assert.match(h.text, /pub enum TraceValue/);
  assert.match(h.text, /SplitMix64/);
  assert.match(h.text, /"engine"/);
  assert.match(h.text, /rust-std/);
});

test("cargo runs the harness and writes json", async (t) => {
  // write a temp crate with the module + main that ticks twice; cargo run; parse JSON
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `node --test port/test/rust-trace.test.mjs`
Expected: FAIL, cannot find `../src/rust-trace.mjs`.

- [ ] **Step 3: Implement**

`TraceValue` + `Trace` as in the spec. Manual JSON writer. `finish` writes the file. `port_trace` accepts `engine: "rust"` and `track`; error message lists `rust`.

- [ ] **Step 4: Run the test**

Run: `node --test port/test/rust-trace.test.mjs`
Expected: PASS (cargo case runs or skips).

- [ ] **Step 5: Commit**

```bash
git add port/src/rust-trace.mjs port/src/trace.mjs port/src/tools.mjs port/test/rust-trace.test.mjs
git commit -m "feat(rust): trace harness with a value API"
```

---

### Task 10: End-to-end, golden report and docs

**Files:**

- Create: `port/test/rust-port.test.mjs`
- Create: `port/test/rust-golden.test.mjs`
- Create: `docs/rust.md`
- Modify: `docs/capabilities.md`
- Modify: `docs/tool-overview.md` (mention the Rust route)

**Interfaces:**

- Consumes everything above.

- [ ] **Step 1: Write the end-to-end test**

Plan `rust-mini` → assert scaffold and targets → write canned `.rs` for every script unit → `port_copy_assets` → `port_verify` `passed === true` → negative variant with a `todo!()` body returns `passed === false` and a `todo-body` finding.

- [ ] **Step 2: Write the golden test**

Run `port_status` + `port_verify`, delete `planId`, `output`, `updated`, `created`, `finished`, `started`, `lastVerify.at`, replace the temp root, compare with `assert.deepEqual` to the checked-in golden.

- [ ] **Step 3: Write the docs**

`docs/rust.md`: route, layout, header merge, scaffold, tracks, verification, trace, limits. `docs/capabilities.md`: add the Rust row. Link from `docs/tool-overview.md`.

- [ ] **Step 4: Run everything**

Run: `npm run test:port`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add port/test/rust-port.test.mjs port/test/rust-golden.test.mjs port/test/fixtures/rust-mini docs/rust.md docs/capabilities.md docs/tool-overview.md
git commit -m "test(rust): end-to-end, golden report and docs"
```

---

### Task 11: CI

**Files:**

- Modify: `.github/workflows/port.yml`

- [ ] **Step 1: Add the toolchain**

Insert after `actions/setup-node@v4`:

```yaml
- uses: dtolnay/rust-toolchain@stable
```

- [ ] **Step 2: Run the suite locally**

Run: `npm run test:port`
Expected: all pass, cargo gate exercised.

- [ ] **Step 3: Commit**

```bash
git add .github/workflows/port.yml
git commit -m "ci: rust toolchain for the port suite"
```

---

## Self-review notes

- Spec coverage: F (Task 1), A1 (2), A2 (4), A3 (6), A4 (3), A5 (5, 7), A6 (8), A7 (9), E1–E3 (10, 11). Phase D/B/C are separate plans.
- The `port_status` return does not include units; tests read `plan.json` from `REVERSEPORT_HOME/ports/<id>/`.
- Cargo edition 2024 is supported by the local 1.98 toolchain; the generated project has no dependencies on the `std` track.
