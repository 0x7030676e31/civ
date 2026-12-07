# Progress

Update this in the same commit as the work. Newest entries first in the log.

## Status

| Milestone | State |
|---|---|
| 0 Skeleton | in progress |
| 1 Land | not started |
| 2 Look | not started |
| 3 to 8 | not started |

## Next

- [ ] Workspace, lints, formatting, `check` command, CI file

## Open questions for the owner

1. **Fights:** wait for the whole party before the first blow? (Changes play. Needed in milestone 5.)
2. **Redraw buildings, trees and props** with the image model, in batches you approve? (Milestone 2.)
3. **Push `rust-rewrite` to GitHub** so Windows builds are made and tested by CI? The repository is public.

## Notes and ideas for later

- The web game fails some test subsets because of a circular import (`render/sprites` and the sprite lists). The
  full suite passes. Not worth fixing there; the Rust design does not allow the cycle.
- Three bugs in the web game that must not be ported are listed in [01](01-decisions.md#bugs-that-must-not-be-ported).

## Windows from Linux

Releases come from a Windows runner. To smoke-test a Windows build locally:

1. Unpack [llvm-mingw](https://github.com/mstorsjo/llvm-mingw/releases) (the `ucrt` Linux archive) anywhere.
2. `rustup target add x86_64-pc-windows-gnullvm`
3. With its `bin` on `PATH` and `CARGO_TARGET_X86_64_PC_WINDOWS_GNULLVM_LINKER=x86_64-w64-mingw32-clang`:
   `cargo build --release --target x86_64-pc-windows-gnullvm`
4. Run the `.exe` with Wine.

## Log

- **2026-12-07** Design written and reviewed. Experiments proved the rendering approach, headless panel images and
  a Windows cross-build. Old places redrawn and merged from `art-trial`.
