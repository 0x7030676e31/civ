# CiV in Rust: rewrite documents

Started 2026-12-07. **Current state and next steps: [PROGRESS.md](PROGRESS.md).** The TypeScript game at `v0.31.0`
(branch `main`) is the reference implementation. This folder says what to build, how, and what depends on what.

## Read in this order

| File | Answers | Read it when |
|---|---|---|
| [01-decisions.md](01-decisions.md) | Why, with what, and what changes on purpose | Before anything |
| [02-game.md](02-game.md) | What the game does, with its numbers | Building or changing a feature |
| [03-dependencies.md](03-dependencies.md) | What each feature needs and what it can break | **Before every change** |
| [04-architecture.md](04-architecture.md) | The design: crates, pixels, state, saves, tests | Writing code |
| [05-art.md](05-art.md) | Where the pictures come from | Anything visual |
| [06-roadmap.md](06-roadmap.md) | Order of work, and plans after parity | Choosing what is next |
| [07-working-rules.md](07-working-rules.md) | How to make a change safely, and code style | Before every change |
| [08-review.md](08-review.md) | What could break, and how it is checked | Doubting the design |
| [PROGRESS.md](PROGRESS.md) | Done, next, open questions | Starting work |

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

## Decisions taken

| Question | Answer | Who |
|---|---|---|
| Engine | `eframe` (egui on wgpu); no large engine | Owner |
| Resolution | One art pixel grid for everything, 16 px tiles | Owner asked, 16 px chosen |
| Art | Keep painted sprites; redraw with a local image model where it is better; no paid artists | Owner |
| Layout and texts | May be revised to keep them simple | Owner |
| Platforms | Windows and Linux | Assumed; macOS can be added |
| Web saves and Chronicle | Not carried over | Assumed |
| Sound | Later | Owner |

Open questions are listed in [PROGRESS.md](PROGRESS.md#open-questions-for-the-owner).
