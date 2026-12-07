# What depends on what

Read the card of every feature you touch **and of every feature it lists under "Feeds"**.

- [Order of one step](#order-of-one-step)
- [Contracts everything relies on](#contracts-everything-relies-on)
- [Map](#map)
- [Feature cards](#feature-cards)
- [Hidden couplings](#hidden-couplings)
- [Checklists for adding things](#checklists-for-adding-things)

For single fields, see [data/state-xref.md](data/state-xref.md). Test names refer to `tests/*.test.ts` at
`v0.31.0`; port each with its feature and keep the name.

## Order of one step

The order is part of the behaviour. Do not reorder without a reason and a test.

| # | System | Reads | Writes |
|---|---|---|---|
| 1 | Clock, land survey | | elapsed |
| 2 | Sky, then conditions | season, chaos level, finale stage | weather, hour, conditions |
| 3 | People, one by one | the whole state, including what earlier people just changed | stock, buildings, plants, claims, positions, loads |
| 4 | Fights | party positions | fight state and result |
| 5 | Animals and great beasts | people, conditions, chaos level, wards | animals, fires, crops, roads, stilled buildings |
| 6 | Fish and sea | terrain, conditions | sight only (sharks are read by fishers) |
| 7 | Chaos | everything | level, heat, clock, knowledge, fires, rifts, troubles |
| 8 | Finale | chaos clock and level, people, buildings, stock | stage, hearth, unrest, outcome |
| 9 | Flux upkeep | stock, buildings, rifts, chaos level | Flux, taint, wards, anchors |
| 10 | Eating | people, buildings, season | food, hunger, wood, departures |
| 11 | Crops | season, weather, rifts, research | fields |
| 12 | Daily hazards | night/morning edges | arrivals, repairs, road washouts, wolf raids |
| 13 | Spoilage | capacity | stock |
| 14 | Wear | paths | street items |
| 15 | Every 2 s: regrowth, then fog. Every 5 s: Codex | | plants, fog, Codex |

If the run is over, nothing advances.

## Contracts everything relies on

Breaking one of these breaks many features at once.

| Contract | Statement | Who relies on it |
|---|---|---|
| **Day length** | 300 s. Every "per day" rate divides by it | All rates, calendar, sky, finale |
| **Worth** | woken or stilled = 0, infused = 2, else 1 | Beds, storage, calm, services, unrest, fire-fighting, crop growth |
| **In use** | built (or only being enlarged), not being removed, not decaying | Almost every building query |
| **Stock** | never negative; spending checks first; "available" subtracts what sites and plans are owed | Building, paying, upgrades |
| **Reservations** | a claimed target or a promised load is released when its holder drops the task or is gone | Gathering, building, hunting, clearing |
| **Grace** | days 1 to 3: no departures, raids, spoilage, upkeep, troubles, rifts, visitors, beast harm or fight danger | Every hazard. New hazards must check it |
| **Paused** | planning allowed; sending, paying, anchoring, deeds and finale actions are not | Interface and commands |
| **Terrain purity** | terrain depends only on seed and position | Saves, chunks, fog, sites, lands |
| **Fixed facts per place** | an old place's danger and haul, and a crop's wild patch, come from their own seeded streams | Showing danger before leaving; saves |
| **Era** | gates buildings, surfaces, jobs, crops, research, levels, widening | Build panel, commands |

## Map

```
 seed ──► terrain ──► founding ──► grid (buildings, paths, plants)
                │                      │        ▲
 sky ─► conditions ──────────► people ─┴─► stock ─► storage, food, spoilage
          │                      ▲  │             │
          ▼                      │  ▼             ▼
       animals ◄──────────── chaos level ◄── pressure (people, buildings, hunger…)
          │                      │   │
          ▼                      ▼   ▼
        Flux ◄──── rifts, fires, troubles ──► injuries, losses
          │                      │
          ▼                      ▼ clock
   ages, research ◄─ knowledge   finale ──► score ──► Chronicle ──► next founding
          ▲
   fog ─► old places ─► expeditions ─► fights ─► artifacts, goods
```

Chaos is a loop: it is computed from the village, and then acts on the village.

## Feature cards

### Terrain
- **Needs:** seed.
- **Feeds:** everything spatial: building, walking, plants, animals, sites, patches, site search, finale kind.
- **Contract:** pure; same answer in any order; no seams; no rivers.
- **Tests:** world (all 5), settlement "finds room for the whole village even on awkward seeds".
- **Changing it:** every existing seed changes. Re-run founding on many seeds; check sites stay reachable.

### Grid and construction
- **Needs:** terrain, stock, era, research (build speed), districts (workshop).
- **Feeds:** walking, beds, storage, calm, heat, chaos sources, services, fire, fog, score, Codex.
- **Contract:** buildings never overlap; street items do not block; a site is blocked until its ground is clear;
  ordered plants never regrow; floors under a home add beds; the hearth cannot be removed.
- **Tests:** settlement, orders, clearing, comforts, living "nothing can be put up far from everything else".
- **Changing it:** walking, door positions and `refreshOrders` (what stands in the way) move together.

### Walking
- **Needs:** terrain, grid, standing trees, weather, road grade, hunger, injury.
- **Feeds:** every job's real output, expeditions, fires, rift containment.
- **Contract:** never onto water, cliffs or buildings; nobody stays inside something built over them; a
  failed search waits before retrying (path search is the most expensive rule).
- **Tests:** settlement "nobody ever walks onto water…", "paths never cut a blocked corner", orders.
- **Changing it:** speed changes shift the whole economy and the difficulty.

### Jobs and tasks
- **Needs:** grid, walking, stock, claims, research, districts, season, conditions, levels.
- **Feeds:** stock, plants, crops, knowledge, Flux, calm (wardens, priests).
- **Contract:** the priority chain in [02](02-game.md#people); one claimant per target; whatever is carried is
  delivered or returned to store; a job's yield is set in one place.
- **Tests:** settlement (gather, build), levels, orders, clearing, handling.
- **Changing it:** a new reason to stop work must release claims. Check the evening, shelter and trial rules.

### Levels and injury
- **Needs:** work done, fights, era.
- **Feeds:** speed, yield, fight strength, explorer sight; deaths.
- **Contract:** changing job resets experience; second hurt kills; hurt people are not sent anywhere.
- **Tests:** levels, chaos "a second injury before healing is fatal", "injuries heal with rest".

### Stock, storage, food
- **Needs:** buildings and their worth, research, boons, season, finale.
- **Feeds:** building, arrivals, departures, chaos (hunger, demands), age requirements, deeds.
- **Contract:** one pool; overflow spoils, never vanishes at once; eating order is fixed.
- **Tests:** living (storage, food values), settlement (hunger), storage.
- **Changing it:** a new good needs a value, an icon, storage rules, eating order and a place in the stores panel.

### Crops
- **Needs:** terrain climate, season, weather, rifts, research, field worth, windmill reach.
- **Feeds:** food, demands, age requirements.
- **Tests:** living (crops), ages "with rotation…", flux "a field in an anchored time pocket races ahead".

### Sky and conditions
- **Needs:** season, chaos level, finale (forced weather).
- **Feeds:** walking, sleep and shelter, crops, fire, road washout, rift rate, Flux yield, beast turning,
  animals, fishing, arrivals (morning edge), repairs, lighting.
- **Contract:** conditions are the only way rules read the sky.
- **Tests:** settlement (night, storm, snow), orders "summer days are longer than winter days", chaos
  "wild weather only comes with high chaos".
- **Changing it:** looks like decoration but is not. Treat it as a rule change.

### Chaos level and heat
- **Needs:** people, buildings, roads, felled plants, hunger, beds, Flux, rifts, fires, beasts, demands.
- **Feeds:** knowledge, troubles, rifts, clock speed, weather, Flux yield, beast turning, vessel bursts,
  newcomers (85), wolf raids, finale menace and unrest, score (time in Flow).
- **Contract:** Stagnation teaches nothing; Flow teaches most; nothing strikes in grace.
- **Tests:** chaos (first 8), districts, camp "benches and pots add nothing".
- **Changing it:** this is the difficulty. Any new building or person-like thing moves the balance.

### Rifts
- **Needs:** chaos level and heat, wards, villager skills, research, boons, stock.
- **Feeds:** Flux, knowledge, crops, roads, buildings, fires, injuries, the hearth in the Unmaking.
- **Contract:** the game never pauses for them; a helper below skill 1 total does not stop ripening; anchored
  rifts neither ripen nor end; paying can never be done for free.
- **Tests:** chaos (rift tests), beasts (hollow, echo, silence), flux (anchors, wards), finale.

### Fire
- **Needs:** flammable buildings, wells, floors, rain, firefighters.
- **Feeds:** destruction, injuries, deaths, chaos.
- **Tests:** chaos "an untended fire takes the building; wardens put it out".

### Flux
- **Needs:** vessels, altar, rifts, beasts, sites.
- **Feeds:** chaos (loose), ages, wards, anchors, infusion (and so worth), finale deeds.
- **Contract:** Flux never moves the clock.
- **Tests:** flux, finale "never skips a trial".
- **Changing it:** infusion changes **worth**, so check every row that uses it.

### Districts
- **Needs:** building positions, level, infusion, Planning.
- **Feeds:** chaos, knowledge, gathering reach, harvests, build speed, tool yield, wolf raids.
- **Tests:** districts.

### Animals and beasts
- **Needs:** terrain biomes, camera focus, people, conditions, chaos, rifts.
- **Feeds:** meat, Flux, injuries, crops, roads, fires, calm (Old oak), site discovery (wisp).
- **Contract:** marked beasts are never announced; spared beasts are never hunted.
- **Tests:** chaos (animals), beasts, handling, living (bodies), art "every frame of a marked animal has an eye".
- **Note:** which herds exist depends on where the camera looks. Keep that, or make it depend on the camp only
  if exact replay is wanted; decide once and write it down.

### Fog and old places
- **Needs:** terrain, walking (reachability), seed.
- **Feeds:** expeditions, artifacts (age requirements), crop seed, wild-patch discovery.
- **Contract:** artifacts enough for every age must be reachable in every world.
- **Tests:** ages (cloud, artifacts), frontier, flux "explorers who cannot reach…", comforts.

### Expeditions and fights
- **Needs:** people, jobs, levels, era, region, grace.
- **Feeds:** goods, knowledge, Flux, artifacts, seed, injuries, deaths, experience.
- **Contract:** the shown danger is the met danger; the card's verdict uses the real fight code; at least two
  stay home; no calling back once blows begin.
- **Tests:** expedition, frontier.
- **Changing it:** combat numbers, aptitudes and foe lists are one balance. Re-run the verdict tests.

### Research and ages
- **Needs:** knowledge, Flux, people, buildings, artifacts, foods, great work.
- **Feeds:** unlocks, reach, level cap, clock speed, demands, danger, finale score.
- **Tests:** ages, orders (eras).
- **Changing it:** every requirement must be reachable at the age before it.

### Finale and score
- **Needs:** clock, chaos, people, buildings, stock, wards, boons.
- **Feeds:** the end of the run, records, embers.
- **Contract:** deeds are limited; the clock never goes down; an ended run stays ended.
- **Tests:** finale.

### Chronicle
- **Needs:** finished runs.
- **Feeds:** founding (land, people, stock, research, sight), rot, firewood, rift reward, tending risk,
  hearth harm, deed price, score.
- **Contract:** paid once per run; a loaded run keeps its starting boons.
- **Tests:** chronicle.
- **Changing it:** a boon's effect and its description read the same number.

### Saves
- **Needs:** all state.
- **Feeds:** continue, export, the home screen's line.
- **Contract:** *save, load, then N steps* equals *N steps*. See [04](04-architecture.md#saves).

## Hidden couplings

Surprises found in the TypeScript. The Rust design removes most; until then, watch for them.

1. **The campfire is special in 15 files:** hearth, storage pile, drop-off, shelter, evening seats,
   immune to moss and silence, exempt from repairs and fire.
2. **Calm lives in three tables** with different values: chaos pressure, heat map, finale unrest. Plus district
   radius, flammable list and infusable list. A change to a shrine touches up to six places.
3. The heat map ignores worth: a woken shrine still cools its district.
4. Job counts act far from the job: wardens reduce chaos, wolf raids, mauling, unrest and crowd attacks.
5. A person's **index in the list** picks their seat by the fire; their id picks their shelter.
6. Messages are also deduplicated by their text.
7. The renderer drives the clock and autosave, and sets where animals are grown.
8. The interface's test controls write the stock directly.
9. Arrivals, repairs and hazards trigger on **changes** of night/morning/midday, which is why that memory must
   be saved.
10. Footprint and door come from sprite definitions, so art edits can change walking and placement.

## Checklists for adding things

With Rust enums the compiler lists most of these. It will not catch balance, text or art.

**A building:** definition (cost, age, category, footprint all ways, door, placement, beds, limit, stages, Flux
price) · flammable · scenery · calm, heat and unrest values · district service · infusable · storage role · art
for each facing and state · lights · Codex entry · card text · build panel · test.

**A resource:** stock · storable · food value and eating order · icon, bundle picture · storage places · spoil ·
messages and costs.

**A job:** era · priority and work function · night or day · rift skill · expedition aptitude · gathers or not ·
fights fire · appearance · counts · hint text.

**A rift:** rules (price, reward, threat, anchor) · where it appears · while loose · eruption · giving when
anchored · surge and Unmaking lists · art, stain, Codex.

**A hazard:** grace · finale · paused · what it logs · counterplay · save any timer.

**An age:** requirements (reachable) · buildings, jobs, crops, surfaces, research · level cap · score worth ·
clock speed · demands · danger · art · boons to match.

**A discovery or boon:** one place applies the effect · the text reads the same number · save · test.

**An animal:** species table · biome lists · game or not · savage or not · art with death and bones · eye
position for marking.

**State of any kind:** it is saved unless it is a cache that can be rebuilt. See the save round-trip test.
