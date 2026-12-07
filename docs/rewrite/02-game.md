# What the game does

The behaviour of `v0.31.0`. Tables of exact values are in [data/rules.json](data/rules.json) and
[data/constants.md](data/constants.md); the TypeScript file named in each section is the authority for details.

Contents: [Units](#units-and-time) · [A run](#a-run) · [World](#world) · [Founding](#founding) ·
[Building](#the-grid-and-building) · [People](#people) · [Goods](#goods-storage-and-food) · [Crops](#crops) ·
[Sky](#sky-and-weather) · [Chaos](#chaos) · [Rifts](#rifts) · [Flux](#flux) · [Districts](#districts) ·
[Exploring](#exploring-and-expeditions) · [Animals](#animals) · [Ages](#research-and-ages) ·
[The end](#the-grand-chaos) · [Between runs](#between-runs) · [Interface](#interface) · [Picture](#picture)

## Units and time

- A tile is 16×16 art pixels. A ground chunk is 32×32 tiles. "Days" are game days of **300 s** at speed 1.
- Speeds: 0 (paused), 1, 2, 4.
- The run is founded at 07:00. The day number starts at 1 and turns at midnight.
- Seasons last 3 days: spring, summer, autumn, winter.
- **Grace** is days 1 to 3. Most harm is switched off.

## A run

Found a camp, gather and build, ride the chaos level, explore for artifacts, advance Embers → Hearth → Bronze,
and when the chaos clock fills (or is called early) survive omens and three trials. The score becomes embers,
spent between runs on lands and memories.

## World

Source: `src/world/`.

- Endless, and a pure function of the seed and position: simplex noise layers for continent, detail, mountain
  ranges with low saddles (passes), peaks, temperature, moisture, rare ground and groves, plus lakes on a
  jittered grid. Biomes are looked up from elevation, temperature and moisture.
- Sea below elevation 0; mountain above 0.62; level (buildable) up to 0.44; steep ground cannot be walked.
- Plants stand on a staggered 13×10 pixel grid: trees (oak, pine, palm, jungle), bushes, rocks, and ground
  cover with no rules attached.
- Ground is drawn as a height field seen from the south, so mountains are pushed up the screen (at most 72 px).
- The save holds the seed and the changes only.

**Porting warnings**

- `hash3` multiplies in 64-bit floating point, then truncates to 32 bits. Plain `wrapping_mul` gives a different
  answer in over 99% of cases. Compute in `f64`, then take the integer part modulo 2³².
- `hashSeed` walks UTF-16 code units.
- JavaScript `^` produces signed 32-bit numbers, and those signs matter inside `hash3`.
- Use the `libm` crate for `sin`, `cos`, `hypot`, `exp`, `atan2` and `pow`, so Windows and Linux agree.
- [data/fixtures.json](data/fixtures.json) is the acceptance test.

## Founding

Source: `src/settlement/village.ts`, `src/game/chronicle.ts`.

- The site is the best open, level spot searching outward from the origin, weighted by the chosen **land**
  (water, woods, mountains). Lands are searched in order and kept 45 tiles apart, so one seed gives four places.
- The camp suits its land: campfire in the middle, up to three hide tents looking in, a storehouse and woodpile
  on the wooded side, two fields on the open side, log seats, a trodden plaza, paths to every door, and a short
  way out towards water between two lanterns. No long road.
- A meadow around the site starts free of trees.
- Stock: 50 wood, 20 stone, 30 berries, 40 wheat, plus the land's extras. Fields start 60% grown.
- Eight founders: 2 woodcutters, 2 foragers, 1 farmer, 1 fisher, 1 builder, 1 stonecutter.

## The grid and building

Source: `src/settlement/settlement.ts`, `world.ts`, `src/game/resources.ts`.

**Placement kinds.** `foundation` buildings lay a floor under themselves and want a path at the door. `ground`
things stand on bare earth. `street` items need a path or floor on or beside their tile and do not block walking.
Only a log seat may stand on a road, and people step over it.

**To place** a building: its age is reached; wood and stone not already promised to other sites suffice (and
Flux, for a ward stone); the gap to some standing building is at most **8 + 2 × age** tiles; its limit is not
reached; every tile is level and free.

**Construction** is ordered work. Trees and boulders in the way, including trees whose crowns would overhang,
must first be cut by woodcutters and stonecutters. Builders then carry material and build. Work takes
`6 + 0.6 × (wood + stone)` builder-seconds.

**Turning.** Everything on the grid faces one of four ways. Side views may have their own footprint.

**Great works** (Great Cairn, Great Hall) are raised once, in three stages, each at full cost.

**Removal** is ordered work (half the build work) and returns half the materials. An unstarted site is simply
cancelled. The campfire cannot be removed.

**Roads and floors**, laid tile by tile:

| Grade | Age | Cost | Effect |
|---|---|---|---|
| Trodden path | I | free | easy walking; storms can wash it out |
| Gravel road | II | 1 stone | 18% faster; washes out half as often |
| Stone road | III | 2 stone | 35% faster; never washes out; half the chaos |
| Packed earth | I | free | automatic under foundation buildings |
| Timber floor | II | 1 wood | +1 bed; a quarter less chaos |
| Stone flags | III | 2 stone | +2 beds; half the chaos; half fire damage |

A building has the floor grade of its poorest tile.

**A building's worth** (used everywhere): woken or stilled = 0, infused = 2, otherwise 1. It is **in use** when
it is not an unfinished site (an enlargement still counts), not being removed, and not decaying.

**Out of use:** `stilled` by moss (the Mossback), silence (a rift) or wear (repairs unpaid).

**Repairs:** each morning after grace, every standing building except the campfire and scenery asks
0.8 wood (total rounded up). Every 6 wood missing puts one random building out of use for a day.

**Street items** without a path decay over 2 days, then collapse, returning half.

### Buildings

| Building | Age | Wood | Stone | Does |
|---|---|---|---|---|
| Hide tent | I | 10 | 0 | 3 beds |
| Thatched hut | II | 20 | 3 | 4 beds |
| Cottage | III | 30 | 13 | 6 beds |
| Campfire (one) | I | 4 | 0 | Heart of the camp; keeps 40 of each good; calm |
| Storehouse | I | 30 | 3 | Places for chosen goods; can be enlarged |
| Woodpile | I | 10 | 0 | 40 more wood; a drop-off for wood |
| Granary | II | 28 | 6 | 50 more of each crop; 6% less eating; less rot (3 count) |
| Field | I | 8 | 0 | Grows a chosen crop |
| Windmill | III | 50 | 24 | +2 on grain harvests nearby |
| Workshop | III | 60 | 40 | Builders nearby 25% faster (2 count) |
| Smithy | III | 40 | 34 | +1 wood and stone per trip nearby |
| Totem | I | 12 | 4 | Calm |
| Lantern | I | 4 | 0 | Calm nearby; deters wolves |
| Well | II | 4 | 12 | Calm; fights fire nearby |
| Shrine | II | 8 | 12 | Calm nearby; a priest studies |
| Temple | III | 30 | 60 | More calm, farther; study twice as good |
| Great Cairn (one) | I | 12 | 10 | Great work of Embers |
| Great Hall (one) | II | 26 | 16 | Great work of Hearth |
| Flux jar | II | 0 | 6 | Keeps 10 Flux |
| Flux vault | III | 10 | 30 | Keeps 60 Flux |
| Ward stone (six) | II | 0 | 15 | Plus 5 Flux. Holds rifts off |
| Flux altar | III | 5 | 35 | A flux-weaver draws Flux |
| Signpost | I | 2 | 0 | Gatherers nearby roam 6 tiles farther (2 count) |
| Market stall | II | 12 | 0 | +15% knowledge by share of homes reached (3 count) |
| Log seat | I | 3 | 0 | Scenery |
| Cooking pot | I | 3 | 2 | Scenery |

Scenery adds no chaos, needs no repairs and does not burn.

## People

Source: `src/settlement/people.ts`, `work.ts`.

**What a person does**, first match wins:

1. Follow a wisp stag's lights.
2. Fight a fire (wardens, builders, idle; not if hurt or carrying).
3. Go to the rift they were sent to and work at it.
4. Travel on an errand (seed or expedition).
5. Walk home if far away (over 45 tiles; explorers exempt).
6. Explore (explorers).
7. Sulk.
8. Sit by the fire (after dark until 22:30; not flux-weavers or explorers; not in a trial).
9. Take cover: hurt, storm, or night (flux-weavers and explorers work at night; nobody sleeps in a trial).
10. Deliver what they carry, or find work for their job.

Chosen targets are **claimed** so two people never head for the same one.

**Jobs.** Gatherers search out to 34 tiles from the depot.

| Job | Work, in order of preference | Time | Brings |
|---|---|---|---|
| Woodcutter | ordered tree → cut a way to a walled-in one → sprung pine → nearest tree | 12 s | 3 wood (+1 axes, +1 smithy). Tree returns in 4 days |
| Stonecutter | ordered boulder → boulder → rock face | 12 / 14 s | 3 stone (+1 masonry, +1 smithy). Boulder returns in 9 days |
| Forager | lantern fruit or moss → anchored bloom → bush (not winter) | 8 to 10 s | 3 berries (+1 baskets). Bush rests 1 day |
| Fisher | random one of the nearest shores; waits out sharks and ice | 9 s | 2 fish (+1 dawn, dusk or rain; +1 baskets) |
| Hunter | marked beast within 45 → body with meat → stalk game | 7 / 5 / 10 s | up to 4 meat a trip, or Flux. Game returns in 7 days |
| Farmer | harvest ripe field → tend (+4% growth) | 5 / 7 s | see [Crops](#crops) |
| Builder | urgent sites first → fetch (5 at a time) and build → remove → clear old places → lay paths (8 at a time) → boulders if no stonecutter | 4 s spells | |
| Warden | marked beast within 24 → patrol the hottest district | 6 s | cools the district |
| Priest (age II) | temple, else shrine | 12 s | knowledge by chaos band (half at a shrine) |
| Flux-weaver (age III) | flux altar | 26 s | 1 Flux (+1 at 70% chaos, +1 in Flux mist); calms 1 |
| Explorer | walk to the edge of the unknown | | |
| Unassigned | stroll; mend the hearth in the end | | |

In the Grand Chaos, builders and unassigned mend the hearth first (11 s, 2 wood, +1 health).

**Walking.** Eight directions, never cutting a blocked corner. Water, steep ground and buildings are closed.
Paving costs 0.7; open ground 1 + 0.55 per tree (+0.35 off level). Large animals cannot enter dense forest.
Long journeys are planned a leg at a time; somebody walled in is returned to camp.

**Levels.** Experience is seconds worked in the present job. Changing job resets it. Level cap by age: 3, 5, 7.
Each level above the first: work 7% faster, 9% chance of one extra item, 10% more health and damage; explorers
see a tile farther per two levels. Lowering a job count moves the least experienced first.

**Hurt.** Rest 1.5 days, walking at 60%. **A second hurt before healing kills.**

**Arrivals.** Each morning and at 13:00, up to 2 newcomers while beds are free, food exceeds two days' eating,
chaos is under 85 and the end has not begun.

## Goods, storage and food

Source: `src/game/storage.ts`, `settlement/daily.ts`.

- One shared stock. Goods: wood, stone, nine foods, knowledge, Flux. Knowledge and Flux need no storage.
- Room for a good = 40 (campfire) + storehouse places set to it × place size × the storehouse's worth +
  40 × woodpiles (wood) + 50 × granaries (crops).
- Storehouse levels: 1/2/3 places of 120/170/230 (ages I/II/III). Storage bins add a place (4 at most);
  Cellars make places half as big again.
- **Rot** after grace: all food 2.5% a day (halved by smoke racks, 15% less per granary up to 3, a third less
  with Granary lore). **Overflow** also spoils: food 40% a day (halved by smoke racks), materials 15%.
- **Eating:** 4 food value per person per day, 6% less per granary (3), 25% more in the Turning. Eaten in the
  order berries, fish, meat, pumpkin, maize, turnips, rice, barley, wheat.
- Food value per unit: berries 0.7, pumpkin 0.8, turnips 0.9, barley 1, fish 1.1, maize 1.1, wheat 1.2,
  rice 1.35, meat 1.5.
- **Hunger** builds with missed meals. Over 0.25 everyone is slower; over 1 somebody leaves (unassigned first).
- **Winter** after grace burns 1.2 wood per person per day (a third less with Wintering). Without it, somebody
  is hurt every 0.16 day.

## Crops

Source: `src/game/crops.ts`, `settlement/daily.ts`, `seeds.ts`.

| Crop | Age | Load | Pace | Winter | Likes |
|---|---|---|---|---|---|
| Wheat | I | 4 | 1.0 | 0 | mild |
| Turnips | I | 5 | 0.85 | 0.35 | cool, damp |
| Barley | II | 4 | 1.2 | 0 | cold or dry |
| Pumpkins | II | 8 | 0.7 | 0 | warm, damp |
| Maize | III | 7 | 0.8 | 0 | warm, wet |
| Rice | III | 5 | 0.9 | 0 | wet |

- Crops are hidden, then heard of (when their age comes), then known. A heard-of crop is learnt by sending one
  person to where it grows wild.
- Growth per day: spring 0.5, summer 0.65, autumn 0.4, winter by hardiness; × pace × 1.5 in rain × 0.5 in ash
  × 1.25 with irrigation × the field's worth. Blight, storms (after grace) and a time pocket push it back.
  Nothing grows in the Turning.
- A ripe field holds 4 loads (5 when shared with a second crop, which needs Crop rotation).
- Harvest = load × ground suitability (0.5 to 1.3), plus 2 per windmill reaching it for grains.

## Sky and weather

Source: `src/atmosphere/sky.ts`, `settlement/conditions.ts`.

- Weather changes every 35 to 90 s from a seasonal forecast. From 38% chaos it may turn unnatural: Flux mist,
  ashfall, violet storm.
- Sunrise and sunset shift with the season.
- **These are rules, not decoration.** Night: people sleep, herds rest, wolves roam. Storm: everyone shelters,
  roads can wash out. Rain, snow, fog, ash and dark slow walking (35% as much on paving). Violet: rifts twice
  as often, more Flux, animals turn sooner. Ash: crops half speed.

## Chaos

Source: `src/chaos/chaos.ts`, `pressure.ts`, `heat.ts`, `events.ts`.

**Level** 0 to 100 drifts towards a target (half the way in half a day). Events add a push that fades over a day.

| Band | From | Knowledge per person per day | Study | Trouble every | Rift every / at most |
|---|---|---|---|---|---|
| Stagnation | 0 | 0 | 0 | never | never |
| Flow | 20 | 0.6 | 1 | 1.6 d | 2.2 d / 1 |
| Turmoil | 60 | 0.25 | 0.5 | 0.9 d | 1.4 d / 2 |
| Collapse | 85 | 0 | 0.5 | 0.45 d | 0.9 d / 3 |

**Target = sources − calm.**

Sources: 5 always · 1 per person · 0.8 per building (less on good floors) · 1.1 per kind of building ·
0.045 per paved tile (stone road half) · 0.3 per felled plant not yet regrown · up to 30 for hunger ·
3 per person without a bed · 0.45 per loose Flux · 3 per anchored rift · unmet demands · 8 in storm ·
4 × strength per rift · 0.7 per marked beast near camp · 7 per fire.

Calm, as strength each × how many count: campfire 3×2, totem 4×2, lantern 1.1×8, well 2×3, shrine 7×5,
temple 13×2, Great Cairn 6, Great Hall 10. Lantern, shrine and temple count in proportion to the settlement
they reach. Also: wardens 4.5 each, priests 2.5 each, Customs 6, held silence 9 each, Old oak nearby 14.

**Demands:** firewood in winter (10); from age III three plentiful foods (6) and a shrine per dozen people (5).

**Heat** is a second map in 8×8 districts: building, paving, stripped land, rifts and past trouble warm it;
calm buildings cool it. Troubles and rifts favour hot places.

**Troubles** (after grace; they come faster as the clock fills): fire, crop blight, rotting stores, work
accident (Flow and up); quarrel, cracked road, wolf mauling (Turmoil and up); double fire (Collapse).

**Fire** grows unless fought (stronger with a well near) or rained on, destroys the building at full damage
(occupants: 20% die, the rest hurt) and can spread within 5 tiles.

**Deeds**, once a day each, 15 food: a gathering (−12 chaos) or a night of misrule (+16 chaos, +3 Flux).

**Surges:** every 2.4 days after grace, warned 0.4 days ahead, 1 + clock/28 blows alternating rift and trouble.

**Clock** (0 to 100): (3.5 + 5 × level/100) a day, 15% faster per age after the first. At 100 the end begins.

**Wolf raids:** at nightfall after grace, a chance rising with chaos and falling with lanterns and wardens to
lose 8 food.

## Rifts

Source: `src/chaos/outbreaks.ts`. A rift starts at strength 0.25 and reaches 2.5 + 4.5 × strength tiles.
It ripens in 1.2 days unless people or a ward hold it. Ripe, it erupts once. Unattended it burns out later.

| Rift | While loose | When ripe | Buy off | Containing gives | Anchored |
|---|---|---|---|---|---|
| Flux leak | | opens a second | 15 stone | 3 Flux | |
| Blight | withers crops | kills nearby crops | 20 food | 5 knowledge | |
| Whispers | muddles work | somebody leaves | 15 food | 8 knowledge | |
| Ember rift | | sets fires | 25 wood | 2 Flux | |
| Time pocket | freezes crops, slows people | frost kills crops, hurts | 20 wood | 2 Flux, 6 knowledge | crops grow 3× |
| Wild bloom | swallows road | swallows 8 road tiles | 15 food | 2 Flux, 4 knowledge | forage all year |
| Hollow | takes stores | takes 30% of stores | 20 stone | 2 Flux, 3 knowledge | gives stone |
| Echo | muddles work | people stop work | 15 food | 10 knowledge | gives knowledge |
| Silence | stills buildings | stills a wide area | 20 wood | 2 Flux | calms |
| Strangers (a visit) | | move on after 0.8 d | 15 food: 2 join, +5 chaos | | |

- Sendable: priests (1.25), wardens and flux-weavers (1), unassigned (0.45). A total of 1 stops ripening.
- Containing takes about 55 skill-seconds × (0.5 + strength). Rites of binding are 1.6× faster.
- A riper rift pays up to about 1.8×, and tending one past 0.65 can hurt.
- Buying off grows 45% dearer each time (forgotten slowly), and 50% dearer in the end.
- Anchoring costs 8 Flux, then 1 a day unless inside a ward.

## Flux

Source: `src/game/flux.ts`, `settlement/flux.ts`.

- **Sources:** flux-weavers, closed rifts, marked beasts, lantern fruit, barrows and vaults, misrule.
- **Vessels** keep it quiet; the rest is loose and stirs chaos. A brimming vessel rarely bursts after grace:
  half is lost and a leak opens.
- **Ward stone:** burns 1 a day; no rift starts or ripens within 8 tiles. Unfed, it goes dark.
- **Infusion** (age II): 10, then 2 a day; the building does double work and gains taint (12% a day). At full
  taint it **wakes**: stops working and opens a rift or turns an animal. It settles in 2.5 days, or at once for 8.
- **Spent on:** ages, anchors, wards, infusion, finale deeds, the Flux shield.

## Districts

Source: `src/settlement/districts.ts`, `src/balance/districts.ts`.

| Building | Radius | Serves |
|---|---|---|
| Lantern, Shrine, Temple | 14, 12, 20 | calm, by share of buildings reached (never under 25%) |
| Signpost | 16 | gatherers |
| Windmill | 12 | fields |
| Workshop | 14 | building sites |
| Smithy | 16 | woodcutters and stonecutters |
| Market stall | 12 | homes |

Radius × (1 + 0.4 per extra level + 0.3 infused + 0.2 with Planning). Three levels; level N needs age N and
costs the building's price × the present level. The reach is drawn on the map.

## Exploring and expeditions

Source: `src/settlement/fog.ts`, `sites.ts`, `expedition.ts`, `combat.ts`, `skirmish.ts`.

**Fog** in 8-tile squares. Sight: 30 around the start (+14 with Far sight), 14 around buildings, 8 around people, 13 for explorers
and travellers (+5 with Wayfinding, which also speeds travel 25%).

**Old places:** seven are promised (hall at 38 tiles, camp 34, barrow 58, garden 52, hall 72, buried city 90,
sealed vault 110) and more are scattered from the seed. Each is emptied once, then may be carted away by
builders for some stone or wood.

**Party:** up to 4 named people, at least 2 stay home, optionally one guardian. Without a guardian they walk
20% faster. They can be called back until blows begin.

**Danger** is fixed per place: level 0.6 to 4.5 from distance (1 per 30 tiles), kind and age; trouble is
beasts, exposure or chaos. Land decides the beasts (cold: white bears; coast: crabs).

**Meeting** (not during grace): 14 s of warning, then rounds every 0.8 s. A person has 14 health; damage depends
on their job's aptitude for that trouble (table in `rules.json`). The guardian hits harder, takes 60% of the
foes' attention and 60% of the damage. Explorers soften foe damage. The party is beaten if the guardian or half
of it falls, or after 24 s. Fallen people are hurt, with a 4% chance of death (9% if beaten). The card's verdict
is the same fight tried 40 times.

**Reward** = haul × (1 + 0.25 per extra member) × 1.5 with Cartography × (0.5 + 0.7 × danger) × 1.25 if nobody
was hurt. Artifacts are not multiplied. Searching takes 25 s; goods arrive when carried home.

## Animals

Source: `src/settlement/wildlife.ts`, `beasts.ts`, `src/game/greatBeasts.ts`, `fish.ts`, `sea.ts`.

- Herds are grown per 22-tile cell from the seed near the camp and the camera, and forgotten when far.
  Species differ in speed, herd size, habitat, shyness, sleep, meat and lifespan (`rules.json`).
- Dead animals leave bodies that hunters strip; bodies rot after 1.5 days. The camp has chickens and sheep.
- **Marked beasts** are never announced. The first appears by about day 4. They stand and watch, creep closer,
  and after grace attack the unwary (wolf, boar, mammoth) or trample crops. Killing one gives Flux and may hurt.
- **Great beasts**, from day 6 or so, one at a time, 3 to 4 days each, left alone or hunted as the player says:
  Mossback (overgrows buildings, leaves picking), Pine ridge (raises pines, good wood), Old oak (calms, daunts;
  killing it stirs 15), Burning stag (fires at night), Wisp stag (leads somebody off until morning), Lantern
  stag (fruit with food and Flux, sometimes whispers).
- Fish swim and leap (sight only). Whales are sight only; **sharks keep fishers off** the shore they are near.

## Research and ages

Source: `src/game/research.ts`, `eras.ts`.

| Age | Discovery (cost, needs) |
|---|---|
| I | Woven baskets 7 · Hafted axes 7 · Smoke racks 8 · Wayfinding 8 |
| II | Storage bins 16 (smoke racks) · Crop rotation 18 · Masonry 15 · Customs 18 · Cartography 15 (wayfinding) · Planning 20 (customs) |
| III | Smelting 30 (axes) · Rites of binding 28 (customs) · Cellars 32 (bins) · Irrigation 30 (rotation) |

Advancing is a choice, once all is met:

| | To Hearth (II) | To Bronze (III) |
|---|---|---|
| Knowledge (spent) | 16 | 30 |
| Flux (spent) | 8 | 24 |
| People | 10 | 14 |
| Buildings | 4 hide tents, 1 totem | 2 thatched huts, 1 shrine |
| Discoveries of the age being left | 2 | 2 |
| Artifacts (kept) | 1 | 3 |
| Great work | Great Cairn | Great Hall |
| Foods with 8 or more | 2 | 3 |

Advancing stirs 6 chaos.

## The Grand Chaos

Source: `src/chaos/finale.ts`, `src/balance/finale.ts`, `src/game/score.ts`.

Starts when the clock fills, or is called from 50% (after grace) for a better score.
Stages: omens 1 d, **Turning** 0.9 d, lull 0.3, **Fracture** 0.9, lull 0.3, **Unmaking** 0.9.
Ordinary troubles, visitors, great beasts and newcomers stop.

The campfire is the **hearth**, with 100 health. **Lost** if it reaches 0, or fewer than 3 people remain at any
time after grace. **Menace** (0.8 to 1.4, from chaos at the omens) multiplies harm.

- **Turning** (endless winter, drought or deluge by the camp's biome): nothing grows; the hearth eats
  (90 + 10 per person) wood a day, more or less by kind, and starves without; every 0.08 day cold hurts,
  drought ignites, or damp rots 10% of food.
- **Fracture:** unrest starts at 30. It rises with chaos, crowding and hunger; falls with totems, shrines,
  temples, great works, wardens and priests. At 100, 13% (at least 3) walk out. Angry people sulk, set fires or
  kick the hearth.
- **Unmaking:** anchored rifts break loose; rifts tear open 5 to 11 tiles from the hearth, ever faster; any rift
  within 18 tiles drains it unless warded.

**Deeds**, once each per trial: share food (4 a head, −20 unrest), oath (25 Flux, −30), feed the hearth
(15 Flux, +18), Flux shield (8 then 14; harm 40% for 100 s; twice).

**Endings:** Ashes (lost), Remnant (survived), **The Edge** (survived with 75% of those present at the omens and
40% of post-grace life in Flow).

**Score:** survivors × 25 × (1, 1.5, 2 by age) · days × 10 · trials × 120 · discoveries × 15 · buildings × 3 ·
artifacts × 30 · days in Flow × 25 · hearth health × 2 · called early (100 − clock) × 8 · ending 0/250/700.

After the end, nothing moves and the end is saved.

## Between runs

Source: `src/game/chronicle.ts`, `records.ts`, `codex.ts`.

- **Embers** = score, paid once per run. The **Chronicle** is a constellation with four arms. Stars can be given
  up for a full refund. A run keeps what it started with.
- Lands: meadow (free), lakeshore 350, woodland 350, highlands 450.
- Heritage: Kin from afar 300 (+2 people and a tent), A second wave 900, Remembered crafts 250, Far sight 200.
- Wardens (order): Granary lore 500 → Wintering 500 → Elder customs 800; Hearth-song 700 → The unquenched 1800.
- Kindlers (chaos): Rift lore 600 → Wildfire hands 700 → Edge-walkers 1200; Rift lore → The kindled hearth 900;
  Spark-kin 350.
- Rivals: Elder customs ✕ Wildfire hands; The unquenched ✕ The kindled hearth.
- **Past runs:** the last 30. **Codex:** buildings, great beasts, rifts and surfaces ever met, shown in a gallery
  world where unmet things are covered. A switch shows everything and is **on** at present.
- **One save**, automatic every 5 s, plus export to and open from a file.

## Interface

- **Home screen:** title over living villages (camp, village or town, any season and weather) with a drifting
  camera, changing about every 28 s; Continue, New run, Chronicle, settings. It never touches the save.
- **Top bar:** tabs Build (B), People (V), Stores (I), Research (U), Chaos (C), Menu (M); resources and the
  chaos meter; age badge opening the age screen. Menu and age screen are modal and stop time.
- **Day panel** (top left, foldable), **speed** (bottom right), message list, return-to-village button.
- **Cards** (top right): person, building, rift, great beast, old place (party picker).
- **Panels:** build (by category and age, "?" two ages ahead, show reach), people (counts and a list; follow,
  reassign), stores, research tree, chaos (forces, deeds, clock, call the end), finale panel.
- **Moments:** age banner, trial herald, ending screen with the score.
- **Mouse:** left uses the tool or inspects, drags when empty-handed; right drags, a click drops the tool, and
  with clear/remove tools it calls marks off; middle picks up what it points at; wheel zooms (1× to 5×) at the
  pointer; a side button glides.
- **Keys** (all rebindable): WASD/arrows move, Q/E zoom, Space pause, Tab speed, G home, Z glide, R road or turn,
  F floor, T clear, X remove, H heat, L signs.
- **Settings:** interface size (0.9 to 1.3), quality (auto/high/medium/low), sway, shadows, particles,
  sharpness, chaos effects, frame limit, frame counter, signs, key bindings.
- Custom tooltips, lists, switches and scrollbars. Even margins; the scrollbar never covers content.

## Picture

Source: `src/render/`. A checklist for parity:

- Ground chunks with seasons; mountains with cliffs and snow; water depth, foam, ice; roads and floors blending.
- Y-sorted things; plant sway; tree shadows that move with the sun; things hidden by buildings and mountains.
- Day and night light with lamp, window and fire lights.
- Rain, snow, storm flashes, fog, leaves, blossom, fireflies, ash, violet haze, clouds, birds, butterflies.
- Rift cracks in the land from 45% chaos; screen distortion from 22%.
- Fog of war as cloud; heat and reach overlays.
- Build preview with grid, reach shading, facing line and doorstep arrow.
- Hover and selection outlines that follow the drawn shape; plaques, signs, progress and health bars.
- Ground fades in; nothing is drawn where no ground exists yet.
