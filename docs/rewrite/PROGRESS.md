# Progress

Update this in the same commit as the work. Newest entries first in the log.

## Status

| Milestone | State |
|---|---|
| 0 Skeleton | **done**. CI passes on Windows and Linux |
| 1 Land | **done** |
| 2 Look | waiting for the owner on resolution and art (see below) |
| 3 to 8 | not started |

## What exists

| Crate | Holds | Tested by |
|---|---|---|
| `civ-core` | JavaScript-compatible arithmetic, hashes, random streams, small maths | unit tests, fixtures |
| `civ-content` | seasons, biomes and their plants, ground colours, plant kinds | through the world fixtures |
| `civ-world` | noise, lakes, water, terrain fields, biomes, plant placing, ground chunks | `tests/fixtures.rs`: three whole chunks match the TypeScript byte for byte |
| `civ-render` | pixel exact scene, camera, chunk streaming, headless drawing | `tests/pixels.rs`, camera tests |
| `civ-app` | the window: seed, season, pan, zoom, what is under the pointer | window drawn headlessly at 100, 125 and 150% scaling |
| `civ-tools` | `check`, `shot` | |

```
cargo run -p civ-app                                      # play with the land
cargo run -p civ-tools -- check                           # before every commit
cargo run -p civ-tools -- shot out.png civ 100 -20 3      # picture of the land: seed, tile x, tile y, zoom
```

`CIV_SHOTS=<folder> cargo test -p civ-app` also saves pictures of the window.

## Next: milestone 2

- [ ] Art export from the TypeScript painters to PNG sheets with manifests (`assets/`), every facing, job,
      breed, mark, season and look; people also in layers. The painters stay as the offline art tool.
- [ ] `civ-content`: sprite names as enums, so a missing picture is a compile or test error
- [ ] Renderer: sprite atlas, sorting by foot line, soft shadows, mountains hiding what stands behind them
- [ ] Plants on the terrain, with wind sway by whole pixel rows
- [ ] Theme module and one real panel; screenshot it for the owner **before building other panels**
- [ ] Agree which sprites to redraw with the image model, and show each batch before using it

Later, noted so they are not forgotten:

- [ ] Rift strength, lift and glints are generated but not drawn yet
- [ ] The chunk's `clearings` (camp lawn) are not passed by the app until founding exists (milestone 3)
- [ ] The showcase's flat world (used by the Codex) is not ported yet (milestone 6)
- [ ] Measure frame time with sprites before deciding on a low resolution first pass for chunks
- [ ] Replace the web release workflow before the first tag from this branch

## Open questions for the owner

1. **Resolution: keep 16 px tiles or move to 32 px?** Asked with comparison pictures on 2026-12-07. Richer
   building art is muddy at 16 px and clear at 32 px. At 32 px every sprite must be drawn again, people and animals
   in painting code (the model does not keep walk frames consistent), and the zoom steps get coarser. **Decide
   before any sprite is ported.**
2. **Which buildings keep the revamp** and which the painted version.
3. **Fights:** wait for the whole party before the first blow? (Changes play. Needed in milestone 5.)

## Art trial of 2026-12-07

`scripts/art/batch.ts`, `batch.py`, `village.py` redraw samples and make comparisons; nothing is in the game.

- Telling the model to keep shapes exactly gives little change. A freer instruction revamps, but only large chunky
  detail survives at 16 px.
- It invents doors and fires if the instruction or style picture mentions them, and copies things out of the style
  picture.
- Side views need their own instruction ("flat straight on, narrow gable"), with the redrawn front as the style.
  Yard things get lost on sides: **draw them as separate sprites**, shared by all facings.
- Cutting out with a magenta background destroys pink things (Flux): cut those from the grey picture.
- Walk cycles drift between frames: people and animals stay painted.

## Notes

- The web game fails some test subsets because of a circular import (`render/sprites` and the sprite lists).
  The full suite passes. Not worth fixing there; the Rust design does not allow the cycle.
- Three bugs in the web game that must not be ported are listed in [01](01-decisions.md#bugs-that-must-not-be-ported).
- The renderer draws one quad per call. Fine for chunks; batch by atlas when sprites arrive.
- Ground chunks are uploaded the frame they are first seen. If that stutters, spread uploads over frames.

## Windows from Linux

Releases come from a Windows runner. To test Windows builds locally:

1. Unpack [llvm-mingw](https://github.com/mstorsjo/llvm-mingw/releases) (the `ucrt` Linux archive) anywhere.
2. `rustup target add x86_64-pc-windows-gnullvm`
3. With its `bin` on `PATH`, `CARGO_TARGET_X86_64_PC_WINDOWS_GNULLVM_LINKER=x86_64-w64-mingw32-clang` and
   `CARGO_TARGET_X86_64_PC_WINDOWS_GNULLVM_RUNNER=wine`:
   `cargo test --workspace --target x86_64-pc-windows-gnullvm` runs the tests as Windows programs.

Last run 2026-12-07: all tests passed under Wine; the release is one executable of about 12 MB using only
Windows' own DLLs. **Not yet tried on real Windows.**

## Log

- **2026-12-07** Branch pushed. CI failed on Windows over line endings, fixed with `.gitattributes`; now green.
  Sample redraws of all buildings and props sent for a decision.
- **2026-12-07** Milestones 0 and 1. World generation ported and matching exactly; renderer on one pixel grid;
  window with pan and zoom; tests pass on Linux and as Windows programs under Wine.
- **2026-12-07** Design written and reviewed. Experiments proved the rendering approach, headless panel images
  and a Windows cross-build. Old places redrawn and merged from `art-trial`.
