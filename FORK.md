# This fork

A preservation-oriented fork of [ReversePort](https://github.com/laaielichter/Reverseport).
Upstream is MIT; this fork keeps the copyright and the REA notice.

## What it adds

- **Rust target.** `port_plan {to: "rust"}` produces a Cargo project, idiomatic module
  paths, header/implementation merging, Rust API maps, Rust-specific verification and a
  trace harness. The agent still writes the ported code.
- **Bevy track.** `rustTrack: "bevy"` scaffolds a Bevy app, sends scenes to spawner
  modules, and ships ECS API maps and system-wiring checks.
- **wgpu track.** `rustTrack: "wgpu"` scaffolds winit/wgpu, adds a surface module, and
  ships renderer API maps and surface/device checks.
- **Progress dashboard.** `reverseport dashboard` reads port plans and writes a static site with a unit rail, plan table and per-plan unit table. The Pages workflow publishes it under `site/dashboard/` whenever `ports/**` changes.
- **Verification** (this fork): full-report golden tests, negative fixtures and a real `cargo check` gate.

## Roadmap

1. Phase F: preservation policy (done).
2. Phase A + E: Rust target and its verification suite (done).
3. Phase D: dashboard and GitHub Pages publishing (done).
4. Phase B: Bevy track (done).
5. Phase C: wgpu track (done).

## What stays upstream

The engine porting routes (Godot, Unity, Unreal, three.js, Godot C#), the deep
analysis tools and the tool contracts are unchanged unless a phase says otherwise.
`port/` stays plain ESM with `node:test`; the TypeScript core is not touched by the
Rust route.

## Out of scope

Encrypted content, DRM, licence checks, anti-cheat and code-signing bypasses. See
[PRESERVATION.md](PRESERVATION.md).

## Upstream

`origin` should point at your fork; `upstream` points at
`https://github.com/laaielichter/Reverseport`. Rebase the fork's commits on upstream
when pulling new releases; the Rust modules are additive and the shared files
(`plan.mjs`, `trace.mjs`, `tools.mjs`) have small, isolated hunks.
