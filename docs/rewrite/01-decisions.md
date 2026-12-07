# Decisions

## Why rewrite

What it buys:

- One native program. No browser, no local web server, no WebGL differences between browsers.
- Boundaries the compiler enforces. The rules cannot import drawing code if the crate does not depend on it.
- Headroom. Ground chunks cost about 150 ms each in the web version and are drawn per pixel on the CPU.
- Saves and randomness that can be made exact and tested.

What it costs:

- Roughly 50,000 lines of TypeScript to redo.
- Interface work gets harder. React and CSS are better than any Rust toolkit at polished panels, and the owner
  cares about interface polish. This is the largest risk, so it is tested early (milestone 2).
- No new content until parity.

The web version's rules are already separate from React and Pixi, so the rules port is mostly translation. The
interface and the renderer are new work.

## Game decisions that carry over

Made by the owner. Do not reopen them without being asked.

- **Chaos is vital.** It is fuel, not only a penalty. Too little stalls the village; too much breaks it.
- A run is **at most about 90 minutes**, ends in the Grand Chaos, and is not meant to be won at first. A first
  run should usually be lost.
- **Flux can never skip or delay the Grand Chaos.** The clock never goes down.
- **Place matters.** Buildings that help should help where they stand, not through a global stat. Storage is the
  accepted exception.
- **No automation.** Micromanagement is part of the game.
- Threats can be **planned for while paused** but only **acted on while time runs**.
- Work is physical: people walk, carry and build. Nothing clears itself.
- **No rivers.** Water is sea and lakes.
- Expeditions are named parties with an optional guardian, and fights are shown.
- Desktop only. Ten ages are the long-term target.
- Keep the game solid and consistent. Before adding an idea, look for the same idea elsewhere and join them.
- **Features are removed or merged only after the exact list has been shown and approved.**

## Technical choices

| Area | Choice | Why | Not chosen |
|---|---|---|---|
| Language | Rust, edition 2024, one pinned nightly | The requested rustfmt options need nightly. No `#![feature]` in the code | Stable plus a second toolchain only for formatting |
| Window, input, UI | `eframe` / `egui` 0.38 | Immediate-mode panels suit a game that reads state every frame; small, readable API | Bevy 0.20: a breaking release every few months, which makes agents write outdated code, and its ECS would reshape rules that already work. macroquad: its egui binding lags behind. Godot with `godot-rust`: good UI and export, but a second language of scene files and a binding layer |
| Drawing | `wgpu` 30, own sprite batcher, WGSL shaders | The picture needs custom lighting and distortion | Drawing the world with egui's painter |
| Rules structure | Plain structs and system functions | Signatures show what each system touches | ECS |
| Rule data | Rust enums and `const` tables | Adding a variant makes the compiler list every place to handle it | Data files for rules: typos and missing entries surface at run time |
| Art data | PNG sheets and a small manifest, embedded in the program | Art can be edited without touching code | Painting sprites in code |
| Saves | `serde` and `serde_json`, versioned | Readable when debugging | `bincode` |
| Worker threads | `rayon` for ground chunks only | | Threads inside the rules |
| Sound | **Left out.** The rules emit events that a sound engine can follow later | Asked for | |

Version note, checked 2026-12-07: `eframe` and `egui-wgpu` 0.38.0 require `wgpu ^30` and `winit ^0.30.13`.
`wgpu` 31 exists but must not be used until egui supports it. Check again before the first `Cargo.toml`.

## Windows

The game must run on Windows, from a downloaded release, on a PC with no internet access.

- Target `x86_64-pc-windows-msvc`. Link the C runtime statically (`-C target-feature=+crt-static`) so nothing
  needs installing.
- Embed every asset and font in the executable. One file to download and run.
- `#![windows_subsystem = "windows"]` in release builds, so no console window opens. Write panics to a log file.
- Give the executable an icon and version information (`winresource` in `build.rs`).
- Keep saves in the user's data folder (`directories` crate), never beside the executable.
- Let wgpu pick DirectX 12, with its other back ends as fallbacks. Show a readable message if none works.
- Build and test on a Windows runner in CI from the first milestone. Cross-building from Linux is not enough.
- The executable is unsigned, so Windows SmartScreen will warn on first run. Say so in the release notes.
- Paths: use `Path` APIs. No hard-coded separators, no reliance on case-sensitive names.

## Deliberate changes from the TypeScript game

Everything not listed here keeps its behaviour.

### Bugs that must not be ported

| Bug in `v0.31.0` | Required behaviour | How it was found |
|---|---|---|
| Injuries are not saved, so reloading heals everyone | Everything in the game state is saved | Reproduced |
| The day's arrival flags are not saved, so each load after 13:00 brings newcomers | Same | Reproduced |
| If somebody carrying material to a site dies or leaves, the site waits for that load for ever | Removing a person releases everything reserved for them | Reproduced |
| Rift missions and wisp-stag lures are not saved | Saved | Read in code |
| Blight and trampling messages say "wheat plot" whatever grows there | Name the crop | Read in code |

### Structure

- Footprint, door, placement and the like belong to the **building definition**, not to its sprite.
- One definition per building holds every fact about it. Today the calming strength of a shrine lives in three
  separate tables.
- The rules advance in **fixed steps of 0.05 s**. Speed 2 means twice as many steps, never longer ones.
- A person's task is **data** (an enum), not a closure, so it can be saved and inspected.
- "Not while paused" is enforced by the rules, not only by the interface.
- Fights are timed by the rules. The picture follows. Today the first blow waits for sprites to touch.
- All random numbers come from named streams whose state is saved, so loading a game continues it exactly.
- Everything is drawn on one pixel grid (see [04](04-architecture.md#pixels)). No scaled or skewed sprites.
- A fight starts when the **whole party** has arrived. Today it starts when the first member arrives and counts
  members still walking (read in code, not reproduced). *This one changes play and is not yet approved.*

## Not in scope

Sound and music, a web build, phones, multiplayer, modding, reading web saves.
