# Roadmap

## The rewrite

In this order. Each milestone ends with something that can be run, and a Windows build that has been tried on
a real Windows PC without internet access. The riskiest questions (Windows, look of the interface, art) come first.

| # | Milestone | Done when |
|---|---|---|
| 0 | **Skeleton** | Workspace, CI on Windows and Linux, an empty window that starts on a Windows PC. A `CLAUDE.md` pointing agents at this folder |
| 1 | **Land** | core, content, world. Fixtures pass. Pan and zoom over generated terrain |
| 2 | **Look** | Art baked to files; sprites drawn on the terrain; the art sheet tool; **one real panel in egui, approved by the owner**. If it is not good enough, revisit the interface choice now |
| 3 | **Village** | Grid, building, walking, jobs, storage, food, seasons, sky rules, saves. A playable camp |
| 4 | **Chaos** | Level, heat, troubles, fire, rifts, Flux, districts |
| 5 | **Wild** | Animals, marked and great beasts, fog, old places, expeditions, fights |
| 6 | **Whole run** | Research, ages, finale, score, Chronicle, records, Codex, home screen |
| 7 | **Picture** | Everything on the [picture checklist](02-game.md#picture) |
| 8 | **Replace** | The owner plays a full run and accepts it. Merge to `main`, retire the web code |

Rules of thumb:

- Port a system with its tests, not before them.
- No new features and no balance changes during the port. Note ideas below instead.
- A milestone is large. Before starting one, list what it will contain and ask about anything unclear.

## After parity

Nothing here is to be built without agreeing it first.

### Next, as agreed

1. **Playtest and tune.** Difficulty was set with scripted players only. The Edge's thresholds, fight danger and
   level strength have not been checked by real play.
2. **Ages IV to VI (Iron, Crown, Sail) and related things, as one release.** Each age brings buildings, a threat,
   one Flux-heavy mechanic and Chronicle stars to match. `docs/design.md` section 4 has the long lists.
   Open ideas for it: boats and sunken sites, searches in stages, animals of hot lands, jungle and lakes,
   abilities at set levels, tools made in workshops and carried by people.

### Agreed but paused

- A herder and a pen: goats and sheep from Hearth, aurochs and horses from Bronze. Horses speed expeditions.
  No carts. Milk as a food.
- Dogs and cats that turn up by themselves; a cat reduces overflow spoilage.
- A watchtower that warns of rifts, fire, bears and wolves, **never** of marked beasts.
- A smokehouse; a healer's hut that needs no healer.
- Events: a trader's cart, a falling star, a great migration.
- Art is shown before behaviour is built.

### Later

- **Consistency:** fold sudden troubles into rifts and weather, bring threats in age by age, cut noisy messages
  such as road washouts.
- **A world that matters:** choice of starting site, stronger biome differences, metal.
- **Chronicle:** vows, a draft at the start of a run, deeds, relics, ruins of past runs.
- **Ages VII to X,** four trials and more endings (`docs/design.md` sections 4 and 6).
- **Sound and music.** The web version's effects are small data definitions that can be exported to WAV
  (`bun run export:assets`), so effects need not be re-synthesised at first. Music is generated live and would
  need porting or rendering.

### Parked

- **Named artifacts with powers** (singing bowl: rifts ripen slower; black mirror: shows the next trouble; seed
  jar: fields never blight). Sketches in `docs/concepts/4-finds.png`. Raise it when planning ages IV to VI.

### Decided against

Automation. Rivers. Animal by-products and clothing (set aside to keep things simple).
