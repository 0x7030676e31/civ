# Design

How the Rust game is built. What it does is in [02](02-game.md); what could go wrong with this design, and how
each risk is checked, is in [08](08-review.md).

## Workspace

```
Cargo.toml            members, shared dependency versions, lints
rust-toolchain.toml   one pinned nightly for building, linting and formatting
rustfmt.toml
crates/
  civ-core/     random numbers, hashes, JavaScript-compatible maths
  civ-content/  what exists: seasons, biomes, plants, ground colours; later buildings, jobs, goods
  civ-world/    terrain, lakes, plants, ground pixels
  civ-sim/      (milestone 3) the rules: state, systems, commands, events
  civ-render/   the picture: wgpu, pixel-exact scene, chunks, later sprites and light
  civ-app/      the program: window, input, panels; the only game binary
  civ-tools/    development commands: check, screenshot, later art and balance
assets/         (milestone 2) sprites, manifests, fonts
```

| Crate | May depend on |
|---|---|
| core | nothing of ours |
| content | core |
| world | core, content |
| sim | core, content, world |
| render | core, content, world, sim (read only) |
| app | all but tools |
| tools | all |

A crate is created when its first code is written, not before.

`core`, `content`, `world` and `sim` are **pure**: no graphics, files, clocks, threads or globals, and the same
inputs give the same outputs on every machine. A `clippy.toml` in each forbids `HashMap` iteration types,
`Instant`, `SystemTime` and the standard library's transcendental functions (use `libm`).

## Pixels

**One art pixel is one world unit. A tile is 16×16. Every piece of art uses this one grid.**

1. Sprites are drawn at their own size. The only transforms are moving by whole pixels and mirroring. The
   drawing interface has no way to scale, rotate or skew.
2. Effects that bend things (sway, leaning shadows) move whole rows by whole pixels.
3. The world is drawn into a texture at one texel per art pixel, then shown at a **whole-number factor** in
   physical screen pixels. Windows display scaling (125%, 150%) does not enter into it.
4. The camera may sit between art pixels: the finished texture is shifted by whole physical pixels.
5. Zoom is a whole number, 1 to 8. It changes at once, keeping the point under the cursor.
6. Light, weather and world overlays are drawn into the same texture, so they share the grid.
7. The interface is separate. Text is rendered at screen resolution; pixel icons are shown at whole multiples.

```
 chunks, sprites ──► scene texture (art pixels) ──► ×zoom, shifted ──► window ──► egui panels
```

## One definition per thing

(milestone 3 on)

```rust
pub struct BuildingDef {
    pub name: &'static str,
    pub age: Age,
    pub cost: Cost,
    pub footprint: Footprint,
    pub door: Option<DoorOffset>,
    pub placement: Placement,
    pub beds: u8,
    pub flammable: bool,
    pub calm: Option<Calm>, // chaos, heat and unrest strengths together
    pub service: Option<Service>,
    // limit, stages, Flux price, storage role, infusable, scenery...
}

pub const fn building(kind: BuildingKind) -> BuildingDef { /* exhaustive match */ }
```

Rules ask for a property, never for a name. No string identifiers.

## State and systems

```rust
pub struct State {
    clock: Clock,
    sky: Sky,
    land: Land,           // buildings, roads, floors, plans, marks, felled plants
    stores: Stores,
    people: People,
    wild: Wildlife,
    explore: Exploration, // fog, old places, parties, fights
    chaos: Chaos,         // level, heat, scars, rifts, fires, surge, visits
    finale: Finale,
    progress: Progress,   // age, discoveries, artifacts, crops, starting boons
    daily: Daily,         // night and morning memory, warnings already given
    claims: Claims,
    rng: Streams,
    journal: Journal,
}
```

`step` is a list of calls in the order of [03](03-dependencies.md#order-of-one-step). Each system takes only the
parts it uses, so its signature is its dependency list:

```rust
pub fn spoil(stores: &mut Stores, land: &Land, progress: &Progress, clock: &Clock, journal: &mut Journal)
```

**People are the exception** and are designed for it. One person's turn can touch almost anything, and must
see what earlier people did, so the person is taken out of the list, updated against a context of separate
borrows, and put back:

```rust
for id in people.order() {
    let mut person = people.take(id);
    behave(&mut person, &mut Context { land, stores, claims, others: people, /* ... */ });
    people.put_back(person);
}
```

Queries over "everybody" made during a turn must count the one who is out. This is covered by invariant tests,
not by the type system.

## Tasks, claims, commands and events

- A task is data (`TaskKind::Fell { plant }`, `Deliver { site }`...), saved with its owner.
- All claims live in one table. Ending a task, changing job, dying and leaving use one release function, which
  also returns material promised to a building site.
- The interface changes nothing directly:

```rust
impl Sim {
    pub fn check(&self, command: &Command) -> Result<(), Blocked>; // why a button is greyed out
    pub fn apply(&mut self, command: Command) -> Result<(), Blocked>;
    pub fn step(&mut self);                                        // 0.05 s
    pub fn drain_events(&mut self) -> Vec<Event>;
}
```

- Events say what changed (`GroundChanged`, `Message`, `FightBegan`, `AgeReached`, `RunEnded`). The renderer
  repaints from them; sound can later be built entirely on them.

## Time and determinism

- Fixed steps of 0.05 s. Speed 2 runs twice as many. Catch-up per frame is capped.
- The renderer blends positions between the last two steps, then rounds to whole pixels.
- Random numbers come only from named streams saved in the state.
- Numbers ported from the TypeScript keep its arithmetic, through `civ_core::js` (see [08](08-review.md)).

## Saves

- `serde` on the whole state; a skipped field must be a rebuildable cache, with a comment.
- `{ "version": N, "seed": ..., "state": ... }`, written to a temporary file and renamed, with a backup.
- Chronicle, records, Codex and settings are separate files in the user's data folder.
- Round-trip test: run, save, load, run both on, compare.

## Terrain and chunks

- `WorldGen` is a pure function of the seed. It caches lakes internally, so it is `Send` but not shared: each
  worker thread builds its own.
- A chunk is 32×32 tiles (512×512 pixels): ground colours, rift strength, lift, plants and glints.
- The app asks a `rayon` pool for chunks nearest the camera first, drops answers for an old seed or season, and
  keeps a bounded cache of textures.
- A low-resolution first pass is **not** ported unless measurements show it is needed.

## Interface

- egui panels read the state each frame. Derived texts live in `civ-sim::view`, where they are tested.
- One theme module owns colours, spacing, frames and fonts. Panels never style egui directly.
- Panels are tested by rendering them to images without a window (`egui_kittest`).

## Tests

| Kind | Checks |
|---|---|
| Fixtures | random numbers, noise, terrain and ground chunks against values from the TypeScript |
| Rules | the TypeScript tests ported by name (about 190) |
| Invariants | after every step: stock not negative; promised material equals what is carried; no claim without a holder; footprints do not overlap |
| Determinism | same seed and commands give the same state; save round trip |
| Pixels | one art pixel becomes exactly zoom × zoom screen pixels, at any camera position |
| Art | palette, clipping, facings, anchors |
| Balance | headless players over many seeds; numbers to read, not pass or fail |

`cargo run -p civ-tools -- check` runs formatting, lints and tests: the same thing CI runs.

## Windows

Releases are built on a Windows runner (`x86_64-pc-windows-msvc`, static C runtime). On Linux, a Windows build
can be smoke-tested with `llvm-mingw` (`x86_64-pc-windows-gnullvm`) and Wine; see
[PROGRESS](PROGRESS.md#windows-from-linux).
