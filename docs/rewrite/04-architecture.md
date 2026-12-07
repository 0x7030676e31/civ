# Architecture

## Workspace

```
crates/
  civ-core/     ids, random streams, hashes, maths, time units
  civ-content/  what exists: enums and tables (buildings, jobs, goods, ages, rifts, species, boons)
  civ-world/    terrain, biomes, plants, ground pixels
  civ-sim/      the rules: state, systems, commands, events
  civ-render/   the picture: wgpu, atlases, chunks, sprites, light, weather, shaders
  civ-app/      the program: window, input, egui panels, saves, settings (only binary)
  civ-tools/    development commands: art sheets and checks, headless runs
assets/         sprites, manifests, fonts, font licences
```

| Crate | May depend on |
|---|---|
| core | nothing of ours |
| content | core |
| world | core, content |
| sim | core, content, world |
| render | core, content, world, sim (**read only**) |
| app | all |

`civ-sim` has no graphics, files, clocks, threads or global variables. Cargo enforces the arrows: if a change
needs a forbidden one, the design is wrong.

## One definition per thing

```rust
pub struct BuildingDef {
    pub name: &'static str,
    pub age: Age,
    pub category: Category,
    pub cost: Cost,
    pub footprint: Footprint,          // front and side shapes
    pub door: Option<DoorOffset>,
    pub placement: Placement,
    pub beds: u8,
    pub limit: Option<u8>,
    pub flammable: bool,
    pub scenery: bool,
    pub calm: Option<Calm>,            // chaos, heat and unrest strengths together
    pub service: Option<Service>,
    pub infusable: bool,
    // storage role, Flux room, stages, Flux price...
}

pub const fn building(kind: BuildingKind) -> BuildingDef { match kind { /* ... */ } }
```

Rules ask for a property (`def.flammable`), never for a name (`kind == Shrine`). No string identifiers.

## State

```rust
pub struct State {
    clock: Clock,
    sky: Sky,
    land: Land,           // buildings, roads, floors, plans, marks, felled plants
    stores: Stores,
    people: People,
    wild: Wildlife,       // animals, marked and great beasts, what they leave
    explore: Exploration, // fog, old places, parties, fights
    chaos: Chaos,         // level, heat, scars, rifts, fires, surge, visits
    finale: Finale,
    progress: Progress,   // age, discoveries, artifacts, crops, starting boons
    daily: Daily,         // night/morning memory, warnings already given
    claims: Claims,
    rng: Streams,         // one per system
    journal: Journal,     // messages
}
```

- Each part keeps its fields private to its module. Others use its methods.
- **A system is a function whose parameters are its dependencies:**

```rust
pub fn spoil(stores: &mut Stores, land: &Land, progress: &Progress, clock: &Clock, journal: &mut Journal)
```

  Adding a parameter is adding a dependency: update [03](03-dependencies.md) in the same commit.
- Do not pass `&mut State` around. The TypeScript passes `World` everywhere; that is the habit to break, and the
  borrow checker will object anyway.
- Research and boon effects are read through one `Modifiers` value built from `Progress`, not through
  `has("axes")` checks scattered in the rules.

## Tasks and reservations

The TypeScript uses closures (`finish`, `cancel`). Use data:

```rust
pub struct Task { pub goal: TileId, pub seconds: f32, pub kind: TaskKind }

pub enum TaskKind {
    Fell { plant: PlantId },
    Pick { plant: PlantId },
    Fetch { material: Material, for_site: BuildingId },
    Deliver { site: BuildingId },
    // ...
}
```

Claims live in one table. Ending a task, changing job, dying and leaving all go through the same release
function, which also gives back material promised to a site.

## Commands and events

The interface never edits state.

```rust
pub enum Command { Place { .. }, Order { .. }, SetJobCount { .. }, SendToRift { .. }, Advance, /* ... */ }

impl Sim {
    pub fn check(&self, command: &Command) -> Result<(), Blocked>;   // greys out buttons and gives the reason
    pub fn apply(&mut self, command: Command) -> Result<(), Blocked>;
    pub fn step(&mut self);                                          // one 0.05 s step
    pub fn drain_events(&mut self) -> Vec<Event>;
}
```

`check` and `apply` share one code path. Commands that act on threats return `Blocked::Paused` when time is
stopped. Test and cheat actions are separate commands that exist only in debug builds.

Events carry what changed (`GroundChanged(area)`, `PlantsChanged(area)`, `Message`, `FightBegan`, `AgeReached`,
`RunEnded`). The renderer repaints from them, the interface announces from them, and **sound can later be built
entirely on them.**

## Time and determinism

- Fixed steps of 0.05 s. The app accumulates real time, runs `speed` times as many, and caps catch-up.
- The renderer blends positions between the last two steps.
- The same seed, start and commands give the same game on Windows and Linux:
  - no `HashMap` or `HashSet` iteration in the rules; use `BTreeMap`, `IndexMap` or vectors;
  - transcendental maths through `libm`;
  - random numbers only from `State::rng` streams;
  - typed ids from saved counters.

## Saves

- `#[derive(Serialize, Deserialize)]` on `State` and everything in it. A skipped field must be a rebuildable
  cache, with a comment saying so.
- File: `{ "version": N, "seed": ..., "state": ... }`. A change of shape bumps the version and adds a migration.
- Write to a temporary file, then rename. Keep the previous save as a backup.
- `chronicle.json`, `records.json`, `codex.json` and `settings.json` are separate files in the same folder.
- **Round-trip test:** run a busy game, save, load, run both on, compare. This one test would have caught all the
  save bugs listed in [01](01-decisions.md#bugs-that-must-not-be-ported).

## Rendering

- `eframe` owns the window. The world is drawn in an `egui_wgpu` paint callback: offscreen passes in `prepare`,
  the result composited in `paint`, panels on top.
- One sprite batcher over texture atlases, nearest-neighbour sampling, integer-friendly camera.
- Draw order: ground, rift cracks, water, flat things, shadows, standing things sorted by foot line, air,
  cloud; then weather, light, overlay and signs.
- Ground chunks: generated by `civ-world` on a `rayon` pool, uploaded as textures, cached (the web version
  keeps 48), repainted on `GroundChanged`. Rust should be several times faster than the web version, but this
  is unmeasured: **measure before porting the low-resolution "sketch" pass**.
- Lighting: a light texture multiplied over the world. Rifts and distortion: WGSL fragment shaders.

## Interface

- egui panels read the state each frame; no copy of the state is needed (the web version builds a snapshot four
  times a second).
- Put derived texts and numbers (card contents, requirement lists) in `civ-sim::view`, where they can be tested.
- One theme module: colours, spacing, frame art, fonts (Jacquard 24 for titles, Pixelify Sans, Nunito). Panels
  use theme widgets, never raw egui styling, so the look is changed in one place.

## Tests

| Kind | Checks |
|---|---|
| Fixtures | random numbers, noise and terrain match [data/fixtures.json](data/fixtures.json) |
| Rules | the TypeScript tests ported by name (about 190) |
| Invariants | after every step in tests: stock not negative; promised material equals what is being carried; no claim without a living holder; footprints do not overlap; every mission points at a live rift |
| Determinism | same seed and commands give the same state; save round trip |
| Art | see [05](05-art.md#checks) |
| Balance | headless players over many seeds, reporting survival and ending; numbers, not pass or fail |
| Performance | step time with 60 people; chunk time; a budget that fails if exceeded |

## Continuous integration

On every push, on `windows-latest` and `ubuntu-latest`: `cargo fmt --check`, `cargo clippy -- -D warnings`,
`cargo test`, release build. On a tag: attach `civ-windows.zip` and `civ-linux.tar.gz`, with notes from the
changelog.

**The release workflow on this branch still builds the web game. Replace it before pushing any tag from here.**

## Code style

Four spaces (`rustfmt` default), blank lines between chunks, descriptive names, comments only where the code
cannot say it. Prefer plain functions and enums over traits and generics until a second user exists.
