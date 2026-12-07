# Art

## Where we are

- About 8,700 lines of TypeScript paint every sprite from shapes into grids of palette letters
  (`src/render/art/`, `src/content/sprites/`).
- The registry holds **99 sprite definitions, 658 animations and 2,663 frames** (counted by building every
  variant, 2026-12-07). All build without error.
- One palette of 46 colours plus a soft shadow.

Code painting is quick for a first version and for variants. It is poor at refinement: the author places
coordinates without seeing them, cannot touch one pixel of one frame, and a change to a drawing routine moves
every frame that uses it. The history shows where that hurt: side and back views redrawn over several releases,
pieces clipped at canvas edges, parts that looked stuck on (lights and trees on beasts), people and animals
hidden or legless, whales drawn twice and the sea serpent removed.

## Plan

### 1. Bake once, then files are the art

Do not port the painting code. Export what it produces, once, to PNG sheets with a manifest, and edit the files
from then on. The existing `scripts/export-assets.ts` exports only each sprite's default variant; the bake must
cover every facing, job, breed, mark, season and look, plus plants, stumps, old places, goods and rift pieces.

Stays as code, because it depends on position or time: ground colours, mountains, water, roads and floors,
weather, light, shaders.

### 2. Format

```
assets/sprites/buildings/cottage.png     one sheet, a row per animation
assets/sprites/buildings/cottage.ron     frame size, anchor, frames per second, rows, light points
```

- PNG so any pixel editor opens it (Aseprite, or the free LibreSprite and Pixelorama).
- `civ-tools art text <sprite>` turns a sheet into palette-letter text grids and back. This lets an agent read
  and change single pixels exactly, with readable diffs. The letters are the ones the code already uses.
- Gameplay facts (footprint, door tile) stay in `civ-content`. A check confirms the picture matches them.

### 3. Draw less

- **People in layers:** body animation, tunic and hair recolour, hat, tool, with a hand point per frame. Thirteen
  jobs become data, and carried tools (a planned feature) become possible.
- **Recolour** for seasons, regions and marks where the shape does not change.
- Effects such as infused, woken, mossed and hushed stay as small pixel filters.
- Rotation of every placed object is an agreed rule, so **a new building costs four views**. Plan for that.

### 4. A review loop

For every new or changed sprite:

1. `civ-tools art sheet <sprite>` renders a contact sheet at 1× and 4×, and a scene: on grass and snow, next to
   neighbours, behind and in front of a person, at night.
2. The agent looks at that image and fixes what is wrong.
3. The owner sees it **before** behaviour is built around it.
4. Its hash is recorded. Art cannot then change by accident.

### Checks

Run in CI:

- only palette colours;
- nothing solid touching the top or sides of a frame;
- every animation that the rules ask for exists, for every facing;
- every markable animal has an eye in every frame;
- shadows and anchors line up with the footprint.

## Who should draw

| Work | Best done by |
|---|---|
| Recolours, props, goods, icons, variants, first drafts | an agent, in text grids |
| The things looked at most: people, homes, great beasts | a person polishing in a pixel editor, over an agent draft |
| Mood and concept ideas | image generators are fine here |
| Final animation frames | not image generators: they do not keep a palette, a grid or a shape between frames |
| Bought packs | only if the licence allows redistribution in a public repository, and the style matches |

My recommendation: **bake, then have a person touch up the dozen most visible sprites.** That is a few evenings of
work and will do more for the look than further rounds of painting code. If nobody wants to draw, agent editing
of text grids with the review loop is still much better than editing drawing routines.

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
