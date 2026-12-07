# CiV in Rust: rewrite documents

Status on 2026-12-07: **planning. No Rust code exists yet.** The TypeScript game at `v0.31.0` (branch `main`) is
the reference implementation. This folder says what to build, how, and what depends on what.

## Read in this order

| File | Answers | Read it when |
|---|---|---|
| [01-decisions.md](01-decisions.md) | Why, with what, and what changes on purpose | Before anything |
| [02-game.md](02-game.md) | What the game does, with its numbers | Building or changing a feature |
| [03-dependencies.md](03-dependencies.md) | What each feature needs and what it can break | **Before every change** |
| [04-architecture.md](04-architecture.md) | Crates, state, systems, saves, rendering, tests | Writing code |
| [05-art.md](05-art.md) | Where the pictures come from | Anything visual |
| [06-roadmap.md](06-roadmap.md) | Order of work, and plans after parity | Choosing what is next |
| [07-working-rules.md](07-working-rules.md) | How to make a change safely | Before every change |

Generated from the TypeScript by `bun scripts/export-rewrite-data.ts` (do not edit by hand):

| File | Holds |
|---|---|
| [data/rules.json](data/rules.json) | Every exported rule table and tuning number |
| [data/structures.json](data/structures.json) | Footprint, door and placement of each placeable thing |
| [data/constants.md](data/constants.md) | Numbers kept inside modules |
| [data/fixtures.json](data/fixtures.json) | Reference values to test the port of random numbers, noise and terrain |
| [data/state-xref.md](data/state-xref.md) | Which module writes and reads each piece of state |

## Which source wins

1. A deliberate change listed in [01-decisions.md](01-decisions.md#deliberate-changes-from-the-typescript-game).
2. The TypeScript code at `v0.31.0`.
3. These documents.
4. `docs/design.md`, which is a long-range design and is partly out of date.

If a document disagrees with the code and no deliberate change covers it, the document is wrong: fix it in the
same commit.

## Open decisions for the owner

Each has a recommendation. Nothing here blocks reading; items 1 to 3 block the first code.

| # | Question | Recommendation |
|---|---|---|
| 1 | Engine | `eframe` (egui on wgpu), no game engine |
| 2 | Is egui's look good enough? | Build one real panel first and approve it before any other UI |
| 3 | Platforms | Windows and Linux. Drop macOS unless wanted |
| 4 | Carry over web saves and the Chronicle? | No. Start fresh |
| 5 | Art | Bake today's sprites to PNG files and treat the files as the source from then on |
| 6 | Rules during the port | Parity first. New content only after the Rust game replaces the web game |
| 7 | Not porting: sprite gallery, UI kit, sound lab, web launcher | Agree. The Codex (an in-game gallery) **is** ported |
