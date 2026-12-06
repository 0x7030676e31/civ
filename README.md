# CiV — Chaos is Vital

Settlement-builder roguelite: React + Vite + Bun, drawn with PixiJS. Design: [docs/design.md](docs/design.md).

```sh
bun install
bun run dev            # the game (home screen, then play) at http://localhost:5173
bun run format         # apply code style (Prettier + ESLint)
bun run lint           # check code style
bun run test           # world generation and settlement rules
bun run build          # typecheck + production build
bun run export:assets  # sprites/nature PNGs, favicon, SFX WAVs → public/
bun scripts/preview-world.ts out.png <seed> [size]          # biome overview, 1 px per tile
bun scripts/preview-terrain.ts out.png <seed> <cx> <cy> <w> <h> [season] [chaos]
```

## Controls

| Mouse                     | Does                                                                            |
| ------------------------- | ------------------------------------------------------------------------------- |
| Left click                | Use the tool, or look at a person, building or outbreak                         |
| Left or right drag        | Move around                                                                     |
| Right click               | Put the tool away                                                               |
| Middle click              | Take up what is pointed at as the thing to build                                |
| Hold a side button or `Z` | Glide towards the pointer (side buttons need Firefox 162 or a Chromium browser) |
| Wheel                     | Zoom                                                                            |

Keys, all changeable under **Menu → Controls**: `WASD` or arrows move (`Shift` faster), `Q` `E` zoom,
`Space` pause, `Tab` change speed, `G` or `Home` return to the village, `B` build, `V` people, `C` chaos,
`I` stores, `U` research, `M` menu, `R` road (turns a building in hand), `F` floor, `T` mark for clearing, `X` mark for removal, `H` chaos heat. While building, `1` to `9` pick
from the open page of the build panel and `Esc` backs out, opening the menu when there is nothing left to close.

## Playing a release (offline)

Download the archive for your system from the [releases page](https://github.com/0x7030676e31/civ/releases),
extract it and start `civ` (`civ.exe` on Windows). No internet connection or installed tooling is needed,
only a web browser.

## Making a release

1. Raise `version` in `package.json` and add a matching `## vX.Y.Z` section to `CHANGELOG.md`.
2. Commit, then `git tag vX.Y.Z` and `git push origin main vX.Y.Z`.
3. The Release workflow builds the Linux, Windows and macOS packages and publishes them.

To build a package locally: `bun run export:assets && bun run build && bun run package linux`.

## Layout

```
src/core      deterministic RNG
src/world     noise, lakes, world fields, biome classification, chunk generation (pure TS)
src/content   data: palette, biomes, sprites, sfx, music
src/atmosphere time of day and weather (pure TS)
src/chaos     the chaos meter, heat map, events and clock (pure TS)
src/game      resources, costs, jobs, calendar and the interface snapshot (pure TS)
src/settlement the tile grid, pathfinding and everything that lives on it (no drawing code)
src/render    pixel painter, sprite art, canvas world renderer, camera, building tool
src/worker    chunk generation worker
src/audio     offline SFX synth, audio engine, adaptive music & ambience
src/ui        React: the game interface, sprite and sound galleries, UI kit
scripts       Bun scripts: asset export, PNG previews, release packaging
tests         Bun tests
```

## Code style

Double quotes, semicolons, 4 space indentation, braces on every block and blank lines between logical chunks.
Use descriptive names; comment only what the code cannot say. Prettier and ESLint enforce the layout.
