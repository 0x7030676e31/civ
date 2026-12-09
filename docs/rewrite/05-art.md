# Art

## Where we are

- About 8,700 lines of TypeScript paint sprites from shapes into grids of palette letters
  (`src/render/art/`, `src/content/sprites/`): 99 definitions, 658 animations, 2,663 frames, one palette of 46
  colours. Code painting is good for first drafts and variants and poor at refinement.
- Old places have been redrawn by an image model (`src/content/placesDrawn.ts`).

## One grid

**One art pixel is one world pixel, and a tile is 16×16, for every piece of art.** People are about 22×28,
homes about 48×48, old places 64×54. Nothing is authored at another scale and resized by the game.
The rules that keep it on screen are in [04](04-architecture.md#pixels).

16 was kept because the existing 2,663 frames use it. A finer grid would mean redrawing every one.

## Where pictures come from

| Picture | Source |
|---|---|
| Buildings and props | A local image model designs, painting code redraws it (see below) |
| Old places | Local image model, from the painted sprite and a style picture (done in the web game: 7 in 4 countries) |
| People | Painting code (TypeScript), exported to PNG |
| Animals, great beasts, fish, sharks, whales, birds | Solid shapes rendered by Blender, faces and markings painted on (see below) |
| Trees and plants | To do |
| Ground, water, roads, weather, light | Code in the game, per pixel |

The painting code is **kept as an offline art tool** that writes PNG files. The game only loads files.

## Animals in the round

Chosen by the owner (2026-12-08) over a jointed rig painted by code, the image model repainting frames and a 3D model
built from its drawing. `scripts/art/animals3d/`: `species.py` measures each animal, `render.py` builds it from
balls and capsules, walks it (a four beat walk, hooves planted) and renders every pose one pixel to a pixel in flat
tones, and `paint.py` runs that and puts on eyes, noses, ears and spots, the outline, the shadow, and the lit eye and
veins of a marked one. It needs Blender and Pillow; the sheets it writes are committed.

A sheet is one row: walking (24), grazing (16), sleeping (12), the body, the bones, then walking down the screen
and up it (24 each). What swims and flies has sheets of its own. `civ-render::sprites` knows the cell sizes and the
ground each walk covers. Growths on the great beasts must root in the body and follow its shape (owner: trees like
lollipops were rejected). The things the great beasts leave on the ground are still the web game's
(`scripts/art/animals.ts`).

What has broken out is made the same way: `anomalies.py` builds each kind's heart (24 frames, 60x68) and the
things sprouting about it (six looks, 20x26) as `heart_<kind>.png` and `sprout_<kind>.png` in `assets/sprites/rifts`.
Each is drawn with no ground at all: the game sinks its foot and puts soil heaved up about it and grass over it
(`civ-render::effects`: `Mound`, `Blades`, `Tuft`), grey pieces tinted from the colour of the ground there, so that
it grows out of whatever it is in (owner, 2026-12-09: bodies on bases of their own looked set down). `stains.py` paints the stained ground in three sizes, dithered so that it thins into the land, with a pit under
the heart. Weather, water and light are not art files: `civ-render::effects` paints and places them. Only the mark floating over a rift still comes
from the web game (`scripts/art/rifts.ts`).

## Structures in the round, painted (the new direction, 2026-12-09)

The owner liked the look of experiment D (painting code with depth: rounded tiles, lit windows, bushes at the foot).
`scripts/art/structures3d/` now has a second pipeline for it: `models2.py` builds plain shapes with a material each,
`render2.py` has Blender write, for every pixel, the material, the light and where along its surface the pixel lies,
`textures.py` paints each surface from that (tile, plaster, brick, stone, boards), and `paint2.py` adds eave shadow,
bushes at the foot, the outline and the ground shadow. Only the cottage is done this way so far; the owner's verdict
decides whether the rest follow.

## Structures in the round

Ten so far (hut, cottage, well, lantern, signpost, granary, smithy, workshop, cairn, great hall); the owner wanted
more texture and nothing hanging, so texture is modelled (single shingles, straw bundles, stone courses, logs,
brick) and the direction mark stands on the ground: `scripts/art/structures3d/`. `models.py` builds each from boxes, cylinders, cones and rows of
shingles; `render.py` renders the four ways it can face in Blender in flat tones, the near edge of the footprint
always at the same pixel; `paint.py` outlines them and lays the shadow, one sheet a structure (south, north, west,
east). Footprints turned sideways are the rules' own. The way in is on the front only, so it is hidden from the
sides; a small thing by the door (reeds, a bucket) tells west from east.

## Structures

Agreed 2026-12-08, tried on the hide tent:

1. FLUX.2 klein redraws each web view with a style picture and a "cozy" instruction. This is the **design**.
2. Painting code redraws that design on the 16 px grid. Every facing is built from the same parts, heights and
   colours (sampled from the design), so rotations cannot drift, and moving things get frames.

The painting code is `crates/civ-tools/src/art/` (shared parts in `parts.rs`). `civ-tools art` writes one strip of
frames per facing into `assets/sprites/buildings/`; `civ-render::sprites` builds them into the program and holds
each one's anchor and frame rate. Smoke, sparks and weather are to be drawn by the game, on top.

Buildings not yet redrawn are the web game's pictures, exported by `scripts/art/placeholders.ts`. Paths, floors,
site stakes and the placing marker are painted in `art/tiles.rs`.

The villagers are rendered in layers by `scripts/art/people3d/`: body, clothes (tunic or robe), hair, hat and
tool, each walking, standing and at five kinds of work, seen from before, behind and the side. A layer holds no
colour: each pixel says its material, how lit it is and how near. `civ-render::people` takes the nearest at every
spot, colours it from an `Outfit` and adds the outline and shadow, so clothes and tools can be changed without
rendering anything. A new hat or tool is a method in `render.py`, a name in `layout.py` and a variant in
`people.rs`.

Vegetation is the web game's, exported by `scripts/art/plants.ts`.

The sprites now in `assets/sprites/structures/` came from the pipeline below. **They were rejected** and are to be
replaced.

`assets/sprites/structures.json` lists each sprite: size, **anchor** (the sprite pixel that stands on the middle
of the footprint's near edge) and, on fronts, **door** (pixels right of the middle, measured on the art; always on
the same doorstep tile as the web rules). East is the mirror of west.

The rejected pipeline, all in `scripts/art/`:

1. `massing.ts` renders the painted bodies, for the size and shape of every view.
2. `catalogue.py` says what each thing is, what it is made of and where its way in is.
3. `assets.py` paints large pictures with FLUX.3 Image Klein.
4. `sprites.py palette` gathers the shared colours (`palette.json`); `make` redraws each painting on the pixel
   grid with FLUX.2 klein and a pixel-art add-on, cuts it out, outlines it and lays the shadow; `check` verifies
   views, loose pixels and doorsteps; `review` shows them on ground with footprints and doors.

Setup (about 16 GB, runs on an 8 GB GPU) is in `generate.py`. FLUX.3 is under the FLUX Kommunity License (free
below 5M USD yearly revenue, not open source); the add-on is CC BY-SA 4.0. The large paintings are not committed.

Learnt:

- FLUX.3 **designs from words** and is far better at it than FLUX.2 klein. Shown a picture, it copies it: no style
  pictures. Name materials once and use them for front and side, which keeps them one building.
- It cannot turn a building. Backs are the mirrored front with the way in painted out; sides are painted afresh.
- "No door" is often ignored on sides: describe what the wall is instead. Look at every view.
- Words barely control proportions; a narrow canvas does. A side may be squeezed by up to a quarter.
- Shrinking a painting makes muddy sprites. Redrawing it at 8× with the add-on and taking one colour per cell is
  crisp. The runtime silently skips more than half of that add-on unless it is renamed (`lora_names.py`).
- The model's backdrop fades towards the edges: cut by lightness and colourlessness, not by one colour.
- Always check on game ground, not only on a plain backdrop.

Old places (`sketches.ts`, `generate.py`, `build.py`) still use FLUX.2 klein alone.

## Every sprite gets

A one pixel dark outline, a soft shadow on the ground, no loose pixels, light from the upper left.

## Checks

Run in CI: nothing solid touches the top or sides of a frame; every animation and facing the rules ask for
exists; every markable animal has an eye in every frame; footprints and anchors match the definitions.
For anything new: render it in a scene, look at it, and show the owner before building on it.

## Direction

Learnt from the owner's feedback. New art follows it.

- Cozy and fitting; warm palette; plum outlines, not black; soft shadows; lit windows and smoke.
- Terrain is smooth: no grain or speckle. Water effects stay restrained.
- Mountains are large structures; forests are clearly forests.
- Everything alive moves, with real walk cycles.
- Buildings face the viewer squarely with deep roofs. Foundations are subtle packed earth.
- Turned buildings have their own squarer shape. **Side walls show no entrance at all.**
- West and east must be tellable apart by a feature that is not door-like. Details on one facing appear on all.
- Things added to a creature look grown from it.
- Light from the upper left (north-west on the map).
