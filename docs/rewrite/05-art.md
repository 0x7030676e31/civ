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
| People, animals, walk cycles | Painting code (TypeScript), exported to PNG. Image models do not keep frames consistent |
| Old places | A local image model, from the painted sprite and a style picture (done: all 7 in 4 countries) |
| Buildings, trees, props | Candidates for the same model pipeline; **each batch is approved before it replaces anything** |
| Ground, water, roads, weather, light | Code in the game, per pixel |

The painting code is **kept as an offline art tool** that writes PNG files. The game only loads files.

## The image pipeline

`scripts/art/`: `sketches.ts` renders painted sprites, `generate.py` asks the model to redraw them,
`pixelate.py` and `build.py` turn pictures into sprites on the grid, `scene.ts` and `looks.ts` show them on
game ground. Setup (about 7 GB, runs on an 8 GB GPU) is described in `generate.py`.

Learnt from the first run:

- Give the painted sprite as the first picture (layout) and the style picture as the second.
- Make variants by editing a chosen picture, so the shape stays.
- Have the model remove the ground, then add the game's own shadow. Cut shapes from a magenta twin of each
  picture, but take colours from the original.
- The game palette alone is too coarse: old places add 32 colours of their own.
- Always check in the running game, not only on a preview sheet.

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
