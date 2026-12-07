# Working rules for agents

## Before changing anything

1. Find the feature's card in [03](03-dependencies.md). Read it, and the cards under **Feeds**.
2. Read the matching section of [02](02-game.md) and the TypeScript it names, if that part is not ported yet.
3. Write down, in the plan or the pull request: *what changes, which cards are touched, which tests guard them.*

## While changing

- One feature per change. Do not tidy neighbouring systems in passing.
- Change a number in its one definition. If you find it in two places, merge them in a separate change first.
- A new dependency between systems is a new function parameter **and** a line in the card.
- State is saved by default. Timers and "was it night" memories are state.
- Anything that harms asks: grace? finale? paused? what can the player do about it? is it announced?
- Never, in `civ-sim`: iterate a hash map, read a clock, use a global, identify things by string.
- Never let the interface or renderer change state except through a command.
- Do not weaken a test to make it pass. If behaviour is meant to change, say so and change the test on purpose.

## Before finishing

```
cargo run -p civ-tools -- check      # formatting, lints, tests: what CI runs
```

For anything visible, take a screenshot (`cargo run -p civ-tools -- shot ...`) and look at it. Do not report a
visual change as working from the code alone.

Update [02](02-game.md), [03](03-dependencies.md) and [PROGRESS](PROGRESS.md) in the same commit as the
behaviour.

## Code style

Formatting is `rustfmt.toml`; lints are in the workspace `Cargo.toml`. Beyond what they check:

- Blank lines between the logical steps of a function. One idea per line.
- Names say what a thing is (`shore_distance`, not `sd`). Units in the name when not obvious (`seconds`).
- Comments say *why*, or what a number means. Not what the next line does.
- Public items have a one-line doc comment.
- Prefer plain functions, structs and enums. Add a trait or generic when there is a second user.
- `match` on our enums lists every variant: no `_` arm, so a new variant is a compile error to handle.
- No `unwrap` outside tests. `expect` only for what cannot happen, saying why.
- No `unsafe`.
- Tuning numbers are named constants beside the definition they tune.
- A module that passes about 500 lines is probably two.

## Ask the owner first

- Removing or merging a feature: show the exact list.
- Changing a rule under [game decisions](01-decisions.md#game-decisions-that-carry-over).
- Starting a milestone or a new round of content.
- A new art style, or new sprites before behaviour is built on them.

## Releases

After a major change: raise the version, add a `CHANGELOG.md` section, commit, tag, push, and confirm the release
workflow succeeded. It is tested on a PC with no internet apart from downloading from GitHub, so a release
must be self-contained.

The repository is public. Commits carry the GitHub login and its noreply address, never a real name or email,
and no local file paths.
