# Progress

Update this in the same commit as the work. Newest entries first in the log.

## Status

| Milestone | State |
|---|---|
| 0 Skeleton | **done**. CI passes on Windows and Linux |
| 1 Land | **done** |
| 2 Look | under way: land, plants, sprites and the interface are in; most art to do |
| 3 Village | **done** but for the gaps listed below; runs on a real Windows PC |
| 4 Chaos | **done** but for what waits on beasts, research and later ages |
| 5 Wild | under way: parts 1 to 5 of 6 |
| 6 to 8 | not started |

## What exists

| Crate | Holds | Tested by |
|---|---|---|
| `civ-core` | JavaScript-compatible arithmetic, hashes, random streams, small maths | unit tests, fixtures |
| `civ-content` | seasons, biomes and their plants, ground colours, plant kinds | through the world fixtures |
| `civ-sim` | the rules: calendar, grid, paths, the founding, building, jobs, living, weather, saves, chaos, fire and troubles, rifts, Flux, districts | `tests/` |
| `civ-world` | noise, lakes, water, terrain fields, biomes, plant placing, ground chunks | `tests/fixtures.rs`: three whole chunks match the TypeScript byte for byte |
| `civ-render` | pixel exact scene, camera, chunk streaming, sprite atlas, plants and wind, mountains that hide, headless drawing | `tests/pixels.rs`, camera, sprite and slice tests |
| `civ-app` | the window, pan and zoom, and the interface (`src/ui/`) | headless: scaling, keys, tools, jobs, every panel at four window sizes |
| `civ-tools` | `check`, `shot`, `preview`, `art` (painting code) | painted files match the painters |

```
cargo run -p civ-app                                      # play
cargo run -p civ-tools -- check                           # before every commit
cargo run -p civ-tools -- shot out.png civ 100 -20 3      # picture of the land: seed, tile x, tile y, zoom
cargo run -p civ-tools -- camp out.png civ 3              # the camp a seed founds: seed, zoom, season
cargo run -p civ-tools -- art                             # repaint building sprites
python3 -I scripts/art/people3d/paint.py                  # render the villagers' layers (Blender)
bun scripts/art/plants.ts                                 # export vegetation, a sheet a season
bun scripts/art/ui.ts                                     # export interface icons and building pictures
bun scripts/art/rifts.ts                                  # export the mark over what wants seeing to
python3 -I scripts/art/animals3d/stains.py                # paint the stained ground of rifts
bun scripts/art/animals.ts                                # export what the great beasts leave
python3 -I scripts/art/animals3d/paint.py [name ...]      # paint the animals in the round (Blender)
bun scripts/art/places.ts                                 # export the old places
python3 scripts/art/fonts.py                              # unpack the interface fonts
```

`CIV_SHOTS=<folder> cargo test -p civ-app` also saves pictures of the window.

## Now: milestone 5, the wild

- [x] Part 1: animals: herds by country, the camp's chickens and sheep, wandering, sleeping, fleeing, dying of age
- [x] Part 2: hunting and carcasses, with the owner's rules (below): body, bones, gone; meat as a food
- [x] Part 3: marked and great beasts, their cards, wolf raids and maulings
- [x] Part 4: fish, sharks and whales; birds and butterflies
- [x] Part 5: cloud over the unknown, explorers, old places and their cards
- [ ] Part 6: expeditions and fights (a party gathers before it strikes, see Decided)

The web game peoples the country the camera looks at. Here the app tells the rules where that is
(`Command::Watch`), so the same seed and commands still give the same run, and animals draw their luck from a
stream of their own. Carcasses give only meat: there is nothing else to drop yet. A marked beast brought down is
stripped of its Flux on the spot and left as bones.

Waiting: chaos weathers do not hurry the turning (milestone 7), nor do the beasts' eyes, sparks and lights glow
yet. Places cannot be searched, nor emptied ones carted away, until expeditions (part 6). Wild patches of crops come
with the other crops (milestone 6), and explorers do not yet see farther with practice or wayfinding.

## Milestone 4, chaos (done)

- [x] Slice 1: the level, what stirs and calms it, knowledge, the clock, the two deeds
- [x] Slice 2: heat by district, sudden troubles, fire and firefighting, surges, the warden's rounds
- [x] Slice 3: rifts and visiting strangers: sending people, paying, their marks on the land, a card for each
- [x] Slice 4: Flux (vessels, wards, anchoring rifts, infusion) and what districts' buildings serve, widening them

Not in the level yet, for want of what causes them: the later ages' demands.

Jars, wards, the altar, feeding and widening need the second or third age, so they cannot be reached in play until
ages arrive (milestone 6). Rift rewards and the night of misrule do give Flux now, and with nowhere to keep it, it
stirs chaos. Waiting on later milestones: a woken building turning a beast and lanterns keeping wolves off (5);
research and boons that add to Flux or reach, such as planning (6); the pictures of dark wards, filling vessels and
woken buildings, and a "show reach" switch (7).

Wolf raids and maulings wait for animals (milestone 5). Rifts are drawn with the web game's hearts, sprouts and
stains; the time pocket's snow, the hollow's floating stones, the echo's doubles, the pulsing rings and their
light are for milestone 7. Violet storms, which shake rifts loose, come with the weathers chaos brings.

## Milestone 3, the village (done)

- [x] Slice 1, the camp and building: calendar and seasons, the founded camp, placing, turning, calling off and
  marking for removal; the app plays it
- [x] Slice 2, people: walking, building sites, felling and hauling, stone, ordered roads and floors, marked
  clearing, removal, moving people between jobs
- [x] Slice 3, living: berries, fish and wheat; eating and hunger; storage room and spoiling; crops; winter
  firewood and cold; sleep; injuries; newcomers and people leaving; news
- [x] Slice 4: weather (without chaos's), sunrise by season, and saves

The save is `save.json` in `%APPDATA%\CiV` (Linux: `~/.local/share/civ`; or `CIV_DATA`), written every 30 s of
play, on opening the menu and on leaving, with the one before kept as a backup. Weather has no rain or snow
drawn yet, only its light (milestone 7).

Not yet as the web game: only wheat (other crops come with learning them); a storehouse's goods cannot be chosen
(its place is wheat); evenings by the fire; repairs; street items wearing without a path; stumps; urgent sites;
storehouse upgrades. Paths are found with the same costs but ties break by order of
discovery, so a seed's paths can differ slightly from the web's.

## Left of milestone 2

Art ([05](05-art.md)), 16 px tiles:

- [x] Agree how structures are made ([05](05-art.md#structures)); prototype: the hide tent, all facings
- [x] Tent painter in the repo (`crates/civ-tools/src/art/`), fire and cloth animated
- [x] Sprites drawn on the land, nearer over farther, with frames; a preview scene in the app
- [x] Owner's look at the tent and forager in the game (2026-12-08): the style is the baseline
- [x] Campfire, storehouse and woodpile, every facing
- [x] Owner's look at those three (2026-12-08): same
- [ ] Redraw the other 22 structures and props that way, replacing the rejected `assets/sprites/structures/`
- [ ] States: great work stages, flux jar and vault fill, ward lit and dark, crop kinds and growth
- [ ] Movement: windmill sails, fires, lanterns, the altar's crystal
- [x] Trees and plants in four seasons: the web game's, exported
- [ ] Restyle trees and plants after the buildings
- [ ] People and animals exported from the painters, every job, breed, mark and look; people also in layers

Code:

- [x] Sprite names as an enum (`civ-render::sprites`), so a missing picture is a compile error
- [ ] Door positions beside each sprite's anchor; footprints from the rules
- [x] Renderer: sprite atlas, runs of one texture in one call, mountains hiding what stands behind them
- [x] The preview scene is gone: the game draws the village
- [x] Plants on the terrain, with wind sway by whole pixel rows (a fixed wind until there is weather)
- [x] Theme module, top bar, day panel, speed, build panel and menu; people, stores, ages and chaos panels
- [x] Owner's approval of the interface (2026-12-08)
- [ ] Later: the ages get a screen of their own, not a list inside research (the owner)

The interface (`crates/civ-app/src/ui/`) reads `ui::model::Model` and hands back requests; it changes nothing
else. Everything in the model comes from `civ-sim`. Layout is decided in `ui/layout.rs`. Not built yet, each waiting for the
rules behind it: home screen, ages screen (its list is in the research panel for now), research tree, what the side cards still lack (below), beast and place cards, alerts, finale, chronicle, ending, key rebinding,
graphics settings, "show reach", the return-to-village button.

Cards open at the right side for people, buildings and rifts, as in the web game (the owner, 2026-12-08). Still
missing from them: choosing a storehouse's goods and a field's crop, "build first". The
storehouse's description already promises the first.

Later, noted so they are not forgotten:

- [ ] Rift strength, lift and glints are generated but not drawn yet
- [ ] The showcase's flat world (used by the Codex) is not ported yet (milestone 6)
- [ ] A low resolution first pass for chunks, only if panning shows it is needed
- [ ] Tree shadows that move with the sun, and the ground fading in (milestone 7)
- [ ] Replace the web release workflow before the first tag from this branch
- [ ] Ship the font licences (`assets/fonts/*-OFL.txt`) with releases

## Open questions for the owner

None.

## Decided

- **Carcasses** (owner, 2026-12-08, new beyond the web game; build with hunting, milestone 5): a dead animal stays
  where it fell. Hunters loot it, carrying off its meat and other drops. Once looted, or after a while unlooted, it
  becomes a skeleton, and some time later disappears. Hunters also loot animals that died by themselves.

- **Fights** (2026-12-08, for milestone 5): a party that is to slay creatures roaming about its target gathers first
  and strikes at once. Creatures that fall on a party on the way do not wait for that.
- **The style** of the tent, forager, campfire, storehouse and woodpile is accepted as the baseline for the other
  art (2026-12-08).

- **16 px tiles** with the richer designs (2026-12-07).
- **Structures:** an image model designs, painting code redraws the design on the grid (2026-12-08). "For the time
  being." The sprites an image pipeline produced were rejected.
- No loose yard things such as the tent's campfire and drying rack. Its skull pole stays.
- A turned building shows no entrance; the mark at its entrance end says which way it faces. Nothing stands in
  front of a door.

## Art notes

- Roads and floors are painted by `civ-render::paving`, ported from the web game: the square tile pictures did not
  join on the diagonal (owner, 2026-12-08). A road is now drawn out as a whole route and ordered on letting go,
  also as on the web. Paving on raised ground is still hidden under it, as before.

- Volcanic ground is painted differently from the web game: it fades in over scorched earth, with mottled basalt
  and lava in cracks. The web game's flat, hard-edged patch looked like a hole (owner, 2026-12-08). Only the
  colour differs; which tiles are volcanic is the same.
- Mirror the layout for east, not the pixels, so the light stays upper left.
- Turned views: the owner wants more depth than the flat ones, above all the woodpile. Showing the far end going
  away was tried and rejected as weird (2026-12-08). Left flat for now.
- The tent is still 5 to 7 px wider than the web one.
- Image generation once ran the machine out of memory. `generate.py` now caps it and refuses when memory is short.

## Notes

- The web game fails some test subsets because of a circular import (`render/sprites` and the sprite lists).
  The full suite passes. Not worth fixing there; the Rust design does not allow the cycle.
- Three bugs in the web game that must not be ported are listed in [01](01-decisions.md#bugs-that-must-not-be-ported).
- Frame cost, 2026-12-08, 1920×1080 at zoom 1 over forest: 5,300 quads, 0.3 ms to order, 6 ms to draw and read
  back. A chunk takes about 50 ms to make on one thread.
- Ground chunks are uploaded the frame they are first seen. If that stutters, spread uploads over frames.

## Windows from Linux

Releases come from a Windows runner. To test Windows builds locally:

1. Unpack [llvm-mingw](https://github.com/mstorsjo/llvm-mingw/releases) (the `ucrt` Linux archive) anywhere.
2. `rustup target add x86_64-pc-windows-gnullvm`
3. With its `bin` on `PATH`, `CARGO_TARGET_X86_64_PC_WINDOWS_GNULLVM_LINKER=x86_64-w64-mingw32-clang` and
   `CARGO_TARGET_X86_64_PC_WINDOWS_GNULLVM_RUNNER=wine`:
   `cargo test --workspace --target x86_64-pc-windows-gnullvm` runs the tests as Windows programs.

**Tried on real Windows (the owner, 2026-12-08).** The first build closed at once: left to choose, wgpu took a
backend that fails on that PC (Intel UHD 630; Direct3D 12 and OpenGL both draw, so most likely Vulkan, though
the log of the failed start was lost). Windows now asks for Direct3D 12, then OpenGL, then Vulkan, moving on
after a start that never drew. The game writes `log.txt` beside the save (`%APPDATA%\CiV`) and opens it in
Notepad when it fails. Saving and loading work there. The whole program can also be run under Wine
(`xvfb-run`, so no window appears on the desktop).

Last run 2026-12-07: all tests passed under Wine; the release is one executable of about 12 MB using only
Windows' own DLLs. 

## Log

- **2026-12-10** Fog and the shadows of clouds are drawn in the compositing shader from noise laid on the world, so
  nothing repeats however far the view is drawn back (the owner saw tiling, as in the web game). The cloud over the
  unknown has twenty heaps of different shapes, each tinted a little differently.
- **2026-12-10** Every building but the four hand-painted ones (tent, storehouse, woodpile, campfire) now uses the
  painted look: 22 structures, and the field at its three stages, in four facings each. No stand-ins from the web
  game are left, and the bushes were dropped (owner: useless).
- **2026-12-09** The owner liked experiment D's painted look, so structures get a second pipeline: Blender writes
  material, light and surface position, and a painter draws real tiles, plaster and stone on them. The cottage is
  done that way; waiting for the verdict before converting the others.
- **2026-12-09** Granary, smithy, workshop, cairn and great hall as solid models too (ten in all), each with real
  texture in the model: single shingles, courses of stone, brick, logs with their ends showing. Twelve left.
- **2026-12-09** Nothing hangs from a building (owner): the storehouse's marker is a barrel at the doorway end, the
  cottage's a rain barrel. Hut thatch is thick bundles in bands over visible wattle; the cottage has rubble
  footing, brick showing through plaster, timber framing, shuttered windows with a flower box, and a back window.
- **2026-12-09** Five structures (thatched hut, cottage, well, lantern, signpost) rebuilt as solid models in
  Blender, four facings each, to see whether this suits the other 17. Waiting for the owner's verdict.
- **2026-12-09** Compact notes; people face the part of a long building nearest them; log seats block the way
  (the owner found walking through them odd); water effects work from tiles and thin out as the view widens (they
  cost 40 ms a frame zoomed out); a shark's fin is its own picture with a wake; rift stains let the grass show
  through.
- **2026-12-09** New anomalies tear their way out of the ground; their stains thin into it. Old places match their
  country, with snow in winter.
- **2026-12-09** Weather and light as in the web game: cloud shadows, fog, rain, snow, lightning, falling leaves,
  fireflies, lamps in the dark and chaos tearing at the picture. Waves, glints and foam on the water.
- **2026-12-09** Villagers rise in level with work, as in the web game; a card for every animal, living or dead,
  with what is on it; crosses on trees and boulders that are to go; z's over whoever sleeps.
- **2026-12-09** Notes no longer stretch, and match the anomaly cards, which lost their pictures; pause holds
  everything still; a whale surfaces facing its way; the hearth is round and no longer offered in the build menu;
  building cards do not repeat the cost.
- **2026-12-09** Villagers redrawn in layers that the game dresses: clothes, hair, hats and tools can be swapped.
  Work looks like the tool in hand.
- **2026-12-09** What breaks out redrawn in the round: nine moving hearts, their sprouts and stains.
- **2026-12-09** Tiles picked out follow the lie of the land, with the grid's corners dotted, and what is in hand shows
  over mountains. Cards for what has broken out, notes that can be waved away. Swimmers seen from above, and kept off
  the shore.
- **2026-12-09** Panels fade away as they come; one face for headings, the blackletter kept for the name; chaos panel
  laid out afresh. A switch in the menu hides the cloud, **to be taken out before release**.
- **2026-12-09** Milestone 5 part 5: cloud, explorers and old places. Ground just outside the window is made ahead.
- **2026-12-09** Every animal and great beast painted in the round, with twice the frames; water life, birds and
  butterflies. Movement is drawn between the rules' steps, at the screen's own rate.
- **2026-12-08** Deer, reindeer, wolf, boar and sheep repainted in the round, with new walks, also towards and away.
- **2026-12-08** Milestone 5 part 3: marked and great beasts, wolf raids and maulings.
- **2026-12-08** Milestone 5 parts 1 and 2: animals, hunting, bodies and bones.
- **2026-12-08** The camera eases: dragging, keys, zoom and being sent somewhere, as on the web.
- **2026-12-08** Roads and floors painted as the web game does; roads are drawn out as routes.
- **2026-12-08** Milestone 4 slice 4: Flux and districts. Reach rings on the land.
- **2026-12-08** Outlines on hover and selection, as the web game's; clicking hits the picture itself.
- **2026-12-08** The game runs on the owner's Windows PC.
- **2026-12-08** A log, and another try at the graphics, after the game closed at once on real Windows.
- **2026-12-08** Job picker and people list redrawn.
- **2026-12-08** Side cards laid out afresh: picture and state at the head, a cross in the corner, short sections.
- **2026-12-08** Side cards for people, buildings and rifts.
- **2026-12-08** Milestone 4 slice 3: rifts. Hover hints filled in.
- **2026-12-08** Volcanic ground repainted.
- **2026-12-08** Milestone 4 slice 2: troubles, fire, surges and district heat.
- **2026-12-08** Milestone 4 slice 1: the chaos level. Windows build handed to the owner to try.
- **2026-12-08** Milestone 3 slice 4: weather and saves. The village milestone is playable.
- **2026-12-08** Milestone 3 slice 3: food, eating, storage, crops, winter, sleep and newcomers.
- **2026-12-08** Milestone 3 slice 2: people walk, build, fell, break stone and lay paths.
- **2026-12-08** Milestone 3 slice 1: the rules crate, the founded camp, building by pointing and clicking.
- **2026-12-08** Campfire, storehouse and woodpile redrawn. The hidden third age no longer shows in the ages list.
- **2026-12-08** The interface: web look, laid out for windows from 1600 points wide down to the smallest.
- **2026-12-08** Plants with wind, one sprite atlas, and mountains that hide what is behind them.
- **2026-12-08** Tent painter ported to Rust; sprites drawn and animated on the land; forager walk cycle exported.
- **2026-12-08** The 65 sprites were rejected. Compared image model, 3D (Blender, TRELLIS.2) and painting code on the
  cottage and tent; agreed on model design redrawn by code.
- **2026-12-08** 65 building and prop sprites made with FLUX.3 and a pixel-art pass, replacing the sample scripts.
- **2026-12-07** Branch pushed. CI failed on Windows over line endings, fixed with `.gitattributes`; now green.
  Sample redraws of all buildings and props sent for a decision.
- **2026-12-07** Milestones 0 and 1. World generation ported and matching exactly; renderer on one pixel grid;
  window with pan and zoom; tests pass on Linux and as Windows programs under Wine.
- **2026-12-07** Design written and reviewed. Experiments proved the rendering approach, headless panel images
  and a Windows cross-build. Old places redrawn and merged from `art-trial`.
