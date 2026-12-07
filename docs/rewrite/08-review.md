# What could break, and how it is checked

A review of the design before building it. Each row says whether the answer has been **proven** (by running
something), is **designed against** (a test or rule will catch it), or is still **open**.

## Proven by experiments on 2026-12-07

| Risk | Result |
|---|---|
| `eframe` 0.38 with a custom wgpu paint callback might not compile as designed | Compiles against `wgpu` 30 |
| Whole-number upscaling might blur or drift | A 2×2 texture shown at 32× gave exact 32×32 blocks, read back pixel by pixel |
| Panels might not be testable without a window | `egui_kittest` rendered a panel to an image |
| The program might need extra DLLs on Windows | A cross-built executable imports only DLLs that ship with Windows 10 and later, and ran under Wine |
| rustfmt options asked for need nightly | `nightly-2026-10-11` has rustfmt and clippy; it is pinned |

## Porting traps found in the TypeScript

Each is reproduced by a helper in `civ_core::js` or the code named, and caught by fixture tests.

| Trap | Why it matters | Answer |
|---|---|---|
| `Math.round(-2.5)` is `-2`; Rust's `round` gives `-3` | Plant positions and many rules use it | `js::round` |
| `a * 374761393 + ...` in the tile hash is floating point, then truncated | `wrapping_mul` differs in over 99% of cases | `js::to_int32` after `f64` arithmetic |
| `seed ^ salt` is a **signed** number, `seed` alone is unsigned, and both are fed to the hash | The same seed gives two different inputs | `js::salted`; callers pass the number JavaScript would |
| The field sampler stores `Float32Array`s | Results differ from pure `f64` | Same types in the same places |
| Writing to `Uint8ClampedArray` rounds half to even | `as u8` truncates | `js::to_u8` |
| `hashSeed` walks UTF-16 code units | Non-ASCII seeds | `encode_utf16` |
| Standard `sin`, `exp`, `pow`, `hypot` can differ between systems | Windows and Linux would grow different worlds | `libm`, enforced by `clippy.toml` |

## Designed against

| Risk | Answer |
|---|---|
| A change in one feature silently breaks another | Crate boundaries, one definition per thing, system signatures, invariant tests, [03](03-dependencies.md) |
| The people update touches nearly everything | Take-and-put-back with a context; invariant tests every step. **The weakest boundary in the design** |
| Forgotten save fields (three bugs in the web game) | Whole-state serialisation and the round-trip test |
| Windows display scaling blurs pixels | The world is sized in physical pixels |
| egui and wgpu versions drift apart | `wgpu` is used only through `eframe`'s re-export; `Cargo.lock` is committed |
| The new code breaks the web game, which is still the reference | Separate folders; the TypeScript tests still run on this branch |
| A tag pushed from this branch publishes a web release | Replace the release workflow before the first tag |
| Pixel art off the grid (the web game skews trees, enlarges ripples and draws 2×2 blocks) | The drawing interface cannot express it; those effects are redone |
| Art pipeline needs a GPU and 7 GB of models | Only to *make* art. The results are files in the repository |

## Open

| Question | Matters from |
|---|---|
| Does egui look good enough for the panels wanted? | Milestone 2 |
| Is the frame rate fine on a weak PC without a low-resolution chunk pass? | Milestone 1 measurements are from this machine only |
| Does it run on a real Windows PC? Wine is not proof | First release |
