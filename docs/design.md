# CiV — Chaos is Vital
### Game Design Document · draft 1 · 2026-12-04

> Build a civilization from a campfire to the edge of reality. Every road, job and system you add makes it more complex, and complexity creates chaos. You can't get rid of chaos, only channel it. Chaos is the fuel of progress, and in the end the **Grand Chaos** comes for everyone. Survive it, see how your story ends, carry what you learned into the next world.

---

## 1. Pillars

1. **Chaos is a resource, not a punishment.** Order without chaos stagnates. Chaos without order collapses. Good play stays near the edge.
2. **The world shapes every run.** An infinite, seeded world with biomes that change the *rules*, not only the numbers.
3. **Growth has a cost.** More roads, people and automation give more power, more fragility and more chaos.
4. **Every run moves you forward.** Runs end. The Chronicle remembers, unlocks and upgrades. No one sees everything in one run.

---

## 2. The loop

```
 ┌───────────── META (The Chronicle) ─────────────┐
 │  spend Echoes & Relics → unlock eras, origins,   │
 │  buildings, upgrades, entropy levels             │
 └──────────────┬───────────────────────▲──────────┘
                ▼                       │
   Run setup: seed · origin · entropy   │ score → Echoes
                ▼                       │ ending → Relics
   Pick a spawn (3 candidate sites)     │
                ▼                       │
   Eras I → … (build, expand, research, │
   ride the chaos; Chaos Clock fills)   │
                ▼                       │
        GRAND CHAOS (4 trials) ─────────┘
```

- **Run length target:** 60–90 min, with save and resume.
- **The Chaos Clock** fills over time *and* with complexity. Advancing fast makes it fill faster. Early runs usually meet the Grand Chaos in era IV–V. Later eras come from meta unlocks and skill.
- **Run setup:** seed (random / daily / custom), **origin** (starting archetype), **entropy level** (optional difficulty modifiers that multiply score).
- **Spawn choice:** the game offers 3 starting sites in different biomes and shows each one's pros and cons. This alone makes runs differ a lot.

---

## 3. World

### 3.1 Generation (infinite, seeded)
- **Chunks** of 32×32 tiles, generated on demand in a worker. Each chunk is a pure function of `(seed, cx, cy)`.
- **Noise layers** (seeded simplex + domain warping):
  - *Continentalness:* very large scale; decides ocean vs land.
  - *Elevation:* fbm + ridged noise for mountain chains.
  - *Temperature:* large-scale bands + noise, minus an elevation lapse rate.
  - *Moisture:* noise + distance to water + a rough rain-shadow effect behind mountains.
  - *Rarity:* sparse noise for volcanic areas, oases, hot springs.
- **Biome** = a lookup on (temperature × moisture), with elevation and water overrides.
- **Water:** ocean below sea level, and **lakes** in low damp country (`src/world/lakes.ts`), with the land carved to meet them. **There are no rivers** (decided: they never looked convincing).
- **Features:** forest density (moisture × temperature noise), resource deposits (Worley-noise clusters: stone, clay, ores), berry bushes, reeds, flint, salt flats.
- **Saves** store only the *seed + changed tiles + entities*. The rest regenerates.

### 3.2 Biomes

| Biome | Climate | Key resources | Pros | Cons |
|---|---|---|---|---|
| **Glacier** | frozen | ice (VII), seals at edges | natural barrier, ice trade later | almost impossible to build on, extreme cold |
| **Tundra** | cold, dry | reindeer, mammoth (I), furs, peat | open land, big herds | brutal winters, **warmth need**, no farming until IV+ |
| **Taiga** | cold, wet | conifer wood, furs, amber | endless wood, fur trade | short growing season, wolves and bears |
| **Temperate forest** | mild, wet | hardwood, deer, boar, berries, mushrooms, honey | balanced, forgiving | dense forest slows building, wolves |
| **Grassland** | mild | grain, horses, aurochs | best farmland, fast roads | little wood or stone, wildfires, exposed to raids |
| **Steppe** | cool, dry | horses, grazing, salt | herding, early horses | poor soil, droughts, sparse water |
| **Scrubland** (mediterranean) | warm, dry summer | olives, grapes, marble, limestone | luxury crops, fine stone | wildfires, summer drought |
| **Desert** | hot, dry | sand→glass, salt, gold, oil (VIII), camels | rare minerals, few predators | **water need**, heat, sandstorms |
| **Savanna** | hot, seasonal | big game, cotton, elephants | rich hunting | predators, dry season |
| **Jungle** | hot, wet | rubber, spices, exotic wood, fruit | plenty of food | **disease**, slow clearing, monkeys steal food |
| **Swamp** | wet | reeds, clay, peat, fowl, oil | early clay and reeds | disease, floods, poor ground for foundations |
| **Hills** | temperate | stone, copper, sheep | mixed economy | slopes slow roads |
| **Mountains** | cold, high | stone, ores, gems, goats, springs | ores, natural defense | hard to build on, avalanches, cold |
| **Coast** | varies | fish, salt, sand, shellfish, seals | fishing, sea trade (VI) | storms, sea raiders, tsunamis (late) |
| **Volcanic** *(rare)* | hot | obsidian, sulfur, ash-fertile soil, geothermal (IX) | very rich | eruptions |
| **Rift-scar** *(era IX+, chaos)* | unreal | Flux crystals | huge Flux income | mutations, spreads over time |

Biomes change **rules**, not just yields: cold adds a *warmth* need, deserts add a *water* need, jungles and swamps add *disease*, grasslands have *wildfire*, coasts have *sea raids*.

### 3.3 Water & terrain features
Ocean (shallow/deep) · lakes · marsh · oasis · hot springs (warmth/health) · cliffs · caves (shelter in era I, later mines).

### 3.4 Seasons & weather
Spring / summer / autumn / winter, with biome-specific weather (blizzards, monsoons, droughts, sandstorms, heatwaves). Seasons keep the economy moving: preserve food for winter, plan around floods, time the harvest.

### 3.5 Animals & ecology

| Animal | Biomes | Yields | Behavior |
|---|---|---|---|
| Hare | most | small meat | passive, breeds fast |
| Deer | forests | meat, hide | flees |
| Boar | forests | meat, hide | fights back when hunted |
| Aurochs / bison | grassland, steppe | lots of meat, hide | herds, stampedes; **domesticate → cattle (II)** |
| Wild horse | steppe, grassland | — | **tame (III) → transport, cavalry** |
| Ibex / goat | mountains | meat, milk | **domesticate (II)** |
| Wild sheep | hills | meat, wool | **domesticate (II)** |
| Reindeer | tundra, taiga | meat, hide | seasonal migrations |
| Mammoth | tundra | huge meat, ivory, bone | era I; **can be hunted to extinction** |
| Wolf | taiga, forest | fur | pack predator; attacks herds and stragglers |
| Bear | forest, taiga | fur, meat | dangerous, hibernates in winter |
| Big cat | savanna, jungle | fur | predator |
| Elephant | savanna, jungle | — | tame (IV) → heavy labor |
| Camel | desert | milk | **domesticate (III) → caravans** |
| Crocodile | swamp, jungle lakes | hide | shore hazard |
| Monkey | jungle | — | steals food from stockpiles |
| Fowl / ducks | wetlands | meat, eggs, feathers | passive |
| Bees | temperate, scrub | honey, wax | apiary (III) |
| Seal | cold coast | fat, fur | coastal |
| Fish shoals | lakes, ocean | fish | seasonal **spawning runs** along shores |
| Whale | ocean | oil, bone | era VI whaling |

**Ecology:** animal populations are simulated per chunk (counts, not agents, except visible individuals). Overhunting and deforestation deplete them and produce **ecological chaos**. Forests regrow slowly and fish stocks recover. Herds migrate.

---

### 3.6 Grid, movement and building (decided)
- **Everything built sits on the 16 px tile grid.** Buildings cover rectangular footprints on level, dry ground. Roads run in **8 directions** and are drawn with rounded, slightly ragged edges.
- **Foundations** are laid automatically under buildings (they will cost resources) and can also be laid on their own. **Street items** (lantern, stall, signpost) need a road or foundation. Buildings should be reached by a road at their entrance.
- **Trees on a tile are felled** automatically when a road or building takes it. Clearing is also a separate action.
- **Walking:** water and steep rock are impassable. Forest slows everyone; **large animals** (mammoth, boar) cannot enter dense forest. Roads are fastest.
- **Mountains** carry no vegetation and can only be crossed through **passes**, low saddles in the ranges that can be paved. Controlling a pass should matter later.
- **Water** (sea and lakes) is drawn as one shape; permanently frozen water is **pack ice**, separate from glacier land.

### 3.7 The settlement economy (decided, first version)
- **Jobs by number:** the player sets how many work each job; a villager list allows looking at, following and reassigning individuals.
- **Goods are carried** by hand to the nearest storehouse, and from it to building sites, so distance and roads matter. Dirt roads are free; foundations cost stone.
- **Grace period (5 days):** nobody starves or leaves, nothing is raided or wrecked. Afterwards hunger drives people away, wolves raid at night (lanterns deter them) and storms wash out roads.
- **Calendar:** a day is 5 real minutes, a season 3 days. Nothing grows or ripens in winter and the water freezes.
- Numbers live in `src/game/resources.ts`, `src/settlement/work.ts` and `world.ts`; saving is browser storage.

### 3.8 Ordered work (decided)
- Roads, floors and buildings are **orders**. Trees in the way (including those whose crowns would hang over)
  wait for woodcutters, boulders for stonecutters (builders if there are none), then builders carry material
  and lay or build.
- **Road grades:** trodden path (I, free), gravel (II, 1 stone: 18% faster, washes out half as often), stone
  (III, 2 stone: 35% faster, never washes out, less chaos).
- **Floor grades:** packed earth (I, free, automatic under buildings), timber (II, 1 wood: +1 bed, a quarter
  less chaos), stone flags (III, 2 stone: +2 beds, half chaos, half fire damage). A building gets the grade of
  its poorest tile.

- **Removal is ordered work too:** builders take buildings down (half the building work) and take up paving.
  Orders not yet begun are just cancelled.

### 3.9 Living chaos (decided and built)
- **Outbreaks** replace pausing choices: Flux leak, blight, whispers, ember rift (plus visiting strangers).
  They ripen in about a day and a quarter. Paying ends one at once; sending people is slower and rewarding.
- **Marked beasts** are never announced; the first appears by the fourth day. They stand still and watch,
  creep towards camp, and after the grace period savage kinds attack the unwary while others trample crops.
  Hunters and wardens bring them down for Flux.
- **Unnatural weather** from about 38% chaos: violet storm (outbreaks twice as often), ashfall (crops half
  speed, slower walking), Flux mist (more Flux, animals turn faster).
- **Wildlife** is grown per 22-tile cell from the seed around camp and view; species differ in sleep, herd
  size, habitat and shyness (`src/settlement/wildlife.ts`).

### 3.10 Stores, fields and death (decided and built)
- **Storage:** the stock is one pool; room for each good comes from the camp pile (40), storehouses (one kind
  at 120, two at 170, three at 230), woodpiles (+60 wood) and granaries (+50 grain and roots). **Overflow
  spoils** (food 40% of the excess a day, materials 15%), not during grace.
- **Crops:** wheat (I), turnips and barley (II), maize (III). Climate fit changes load size (`src/game/crops.ts`).
- **Street items** stand on or beside a path; without one they go dark and **fall into disrepair**, collapsing
  after two days.
- **Animals** age and die; hunters strip bodies in trips; bodies rot after a day and a half.

### 3.11 Places, crops and reach (decided and built)
- Storehouses have **places** (1, 2, 3 by level; a fourth reserved for research), each holding one chosen good.
- Foods have **different food values** (`FOOD_VALUE`); the stock total is shown in food.
- Crops are **known / revealed / hidden**. Eras reveal them; a revealed crop is learnt by fetching seed from
  its wild patch. A second crop per field is reserved for research.
- New buildings must be within **8 + 2 × era tiles of any standing building**.
- While placing, ground out of reach is shaded (flat under cloud) and the building in hand shows its front: a
  line along that side and an arrow on the doorstep (`src/render/ground.ts`, `src/render/arrow.ts`).

### 3.12 Exploration, research and ages (decided and built)
- **Fog:** 8-tile squares; lifted around the camp, buildings and people, much farther by explorers and
  expeditions.
- **Sites** (`src/settlement/sites.ts`): five kinds scattered from the seed, with promised ones reachable near
  the village so artifacts can always be found. One expedition empties a site.
- **Research** (`src/game/research.ts`): thirteen discoveries across eras I–III.
- **Advancing** asks for knowledge, people, buildings, two discoveries of the age, artifacts (1, then 3), a
  monument in three stages and 2 then 3 kinds of food. **Demands:** winter firewood from II; three foods and a
  shrine per dozen people from III; unmet ones stir chaos.
- **Rotation:** buildings with a door face any of four ways, with their own back and side views.

### 3.13 Flux and the rifts that can be kept (decided and built)
- **Keeping:** jars (Hearth, 10) and vaults (Bronze, 60) keep Flux quiet; only what has no room stirs chaos.
  A brimming vessel rarely bursts, spilling half of it and opening a leak.
- **Wards:** a ward stone (15 stone, 5 Flux, 1 Flux a day, at most six) holds rifts from opening or ripening
  within 8 tiles.
- **Infusion:** from Hearth, 10 Flux and 2 a day make a building do twice its work. Taint rises 12% a day; at
  100% it **wakes**: it stops working and opens a rift or turns an animal, then settles by itself (or at once
  for 8 Flux). It is never lost.
- **Rifts:** the time pocket and the wild bloom can be **anchored** for 8 Flux, then held by a ward or 1 Flux a
  day: crops race in the one, foragers gather the year round in the other.
- Numbers live in `src/game/flux.ts`.
- **Parked:** artifacts stay a plain count for now. More beasts, rifts, buildings and events are planned next;
  concept sheets are in `docs/concepts/`.

### 3.13b Comforts (decided and built)
- **Newcomers:** up to two each morning and midday while beds and two days of food are spare.
- **Signs** (goods plaques, no-road marks) show on the building pointed at or selected; L shows all. Warnings
  (collapse, waking, rifts) always show.
- **Emptied old places** can be ordered cleared; builders save some stone or wood.

### 3.13c Hardship (decided and built)
Decided: a first run should usually be lost. Pressure comes from a brutal finale, a dangerous middle,
scarcity and less safety; threats can be planned against while paused but only acted on while time runs.
The numbers are gathered in `src/game/hardship.ts` and `src/chaos/finale.ts`.
- **Surges** every 2.4 days after the grace period, warned 0.4 days ahead.
- **Upkeep**, food rot, winter firewood in every age, scarcer Flux, escalating price of buying rifts off.
- **The finale:** trials of 0.9 days, each action once, and a menace of 80–140% set by chaos at the omens.

### 3.13d The Chronicle (decided and built)

The first slice of section 7: one currency (**embers**, in place of Echoes), lands (Origins) and memories
(Heritage and Lore). Relics, Codex and Entropy modifiers are still to come. v0.19.0 made it a constellation with the opposing
arms (Wardens and Kindlers), rival stars and giving stars up for their embers.

Meta-progression, kept in browser storage (`civ.chronicle.v1`) beside the past runs. Score becomes **embers**
(once per run id; runs already recorded when the ledger is first made are counted). Embers buy **lands** and
**memories**; a run stores what it began with (`WorldData.start`) so loading restores the same boons.

- Lands differ by what the site search weighs (water, woods, mountains) and each kind keeps 45 tiles away
  from the kinds before it, so one seed offers different places. The meadow weights are the original ones.
- Memories are meant to matter in the late game as ages are added (the target is ten): earlier hard numbers
  are reduced for the whole run (rot, firewood, hearth harm), not only at the start.
- Planned: more memories and lands with each new age and biome; the pricing assumes scores of 1000 to 3000.

### 3.13e The home screen (decided and built)

The game opens on a title over **postcards**: villages grown at once (`settlement/postcard.ts`: the camp, a
village or a town, on any of the four lands, with a random season, hour and weather) and drawn by the normal
renderer, which is told to drift its camera and never save. A new postcard fades in about every 28 seconds
(built while the screen is dark, since a world takes about half a second to make). Continue loads the saved
world only when pressed. On low graphics quality the postcards stand still.

### 3.13f Fuel (decided and built)

Chaos as something wanted. Each age asks for Flux on top of knowledge (`EraNeeds.flux`: 8 for Hearth, 24 for
Bronze, to be extended for every later age). A rift is worth `1 + 1.2 * (strength - 0.3)` times its reward when
closed, so ripe ones pay more. The finale's Flux shield (`SHIELD` in finale.ts) blunts harm but never touches the
clock, so Flux cannot skip the Grand Chaos. The Edge's thresholds were not retuned: only a bot that closes rifts
was run, and it earned about 2 Flux a day.

### 3.13g The Codex, one save, and the first sight of ground (decided and built)

- **The Codex** is the gallery of everything in the game (every building in every state, the great beasts, rifts, roads
  and floors) in a world apart. It is reached from the home screen and the menu. What a player has not met is
  blacked out and named "???" (`src/game/codex.ts` keeps `civ.codex.v1`); `SHOW_EVERYTHING` in that file forces
  everything visible, and is **on** for now.
- **One save.** The three slots are gone: the game keeps a single automatic save and can export or open a file.
  Slot data already in a browser is left where it is, unread.
- **Ground comes first.** Chunks are made in workers and take a good while on weak machines, so each is first
  *sketched* (a flat sixteenth-resolution picture, about a tenth of the work, by a worker of its own) and
  nothing is drawn where there is no ground. The full chunk fades in over its sketch.
- **Layout.** Tuning numbers live in `src/balance/`. The world is split into `world.ts` (the class), `daily.ts`
  (food, firewood, repairs, crops and hazards), `data.ts` (saved shapes) and `current.ts` (the world being
  played). The renderer's ground is `render/chunkManager.ts`.

### 3.13h Parties and danger (decided and built)

- An expedition to an old place is a **party of up to four, chosen by name**, and one of them may be named its
  **guardian**: the one who stands in front and takes the first blow. Without one the party walks 20% faster but
  nobody stands in front. At least two people always stay at home.
- Every place has a **danger** (`src/settlement/expedition.ts`, numbers in `src/balance/expedition.ts`): a level from
  distance, kind of place and age, and one **kind of trouble**: beasts, exposure or chaos. It is always the same
  for the same place, so it is shown before anyone leaves.
- What people are decides what they hold: fighters (wardens, hunters) answer beasts, providers (foragers, hunters)
  answer exposure, warders (Flux-weavers, priests) answer chaos, and scouts (explorers) take the edge off all of
  it. The guardian counts one and a half times. The card says how well covered a chosen party is.
- At the place the party **waits 14 seconds** on what is there (the player may call it back), then it comes:
  held, or the one in front is hurt (and, if badly short, a second), and a party that fell far short turns back
  with nothing. People usually come home hurt; each one struck has a small chance of not living. The first days of a
  run are quiet.
- **The fight is real and shown** (`src/settlement/combat.ts`, `skirmish.ts`; numbers in `src/balance/combat.ts` and
  `skirmish.ts`). The warning is the foes coming: a boar for a small danger, a wolf pack (with a **dire wolf** at its
  head once the danger is high), a **bear** for the worst, **shades** for chaos, and for exposure the weather itself
  (not drawn, only felt). Then rounds of blows, 0.8 s apart: everyone has health, a blow misses a quarter of the time,
  and what a person strikes for comes from their trade against that trouble (the same aptitudes that rate the party
  on the card). The guardian stands in front: it draws the leader's and most of the foes' blows, takes 40% less of
  each, and has more health. A bar of health shows over each foe and each member of the party.
  The party **holds** when every foe is down, and is **beaten** when its guardian is down, half the party is, or
  24 seconds have passed; it then turns back with nothing. Those brought down are hurt, with a small chance of
  not living (more if it was beaten); those left under 30% health are hurt too. In the picture the party forms a line (the guardian a step forward), each person walks up to a foe and strikes it, the foes go to their marks and thrust, and the first blows land only once somebody is up against a foe. The card's verdict (well covered,
  thin, open) is the same fight tried out forty times. Calling the party back is only possible before the blows.

### 3.13i Professions that are learned (decided and built)

- Every villager has **experience in their present trade**, in seconds worked (`src/balance/levels.ts`): work that
  has a plan to carry out teaches, and so do exploring, searching an old place and fighting (more for a won fight).
  A level is reached at set amounts (300, 800, 1600, 2700 ... seconds), but **the age holds levels back**: three in
  the first, then two more with each age (to ten), so later ages have room to grow into.
- **Changing trade starts the new one at level 1** (only the present trade's experience is kept). Taking somebody off
  a trade by the jobs list moves **the least practised** first.
- A level makes work 7% faster, gives a 9% chance per level above the first of one more of what is gathered, makes
  a person 10% tougher and hit harder in a fight, and lets an explorer see a tile farther for each two levels.
- Not yet built: abilities that open at set levels, and tools that workshops make for people to carry (to
  be designed with the later ages).

### 3.13j Districts: buildings serve the places about them (decided and built)

- The buildings that used to give one global bonus now serve **the places within their reach**
  (`src/settlement/districts.ts`, numbers in `src/balance/districts.ts`): the **lantern, shrine and temple** calm chaos in
  proportion to how much of the settlement lies within their reach (never less than a quarter of their worth); the **signpost**
  sends the gatherers who work near it farther; the **windmill** enlarges the grain from fields near it; the **workshop**
  speeds the builders working near it; the **smithy** gives tools to woodcutters and stonecutters near it; and the **market
  stall** adds knowledge in proportion to how many homes it reaches. Granaries, woodpiles and storehouses are storage and stay global.
- A building's reach is its radius, widened by **levels** (**Widen** on its card: three levels, one more age each, for its own
  price again per level), by **Flux** (an infused one reaches 30% farther) and by research (**Planning** makes every reach a fifth longer).
- **Seeing reach:** looking at such a building, or placing one, draws its reach (and that of its kind); **Show reach** in the build
  panel draws all of them, and the card says what is covered now.

### 3.13k The frontier: risk pays, far places, cold lands and the sea (decided and built)

- **Risk pays.** A place's haul is multiplied by `0.5 + 0.7 × its danger` (about 1.2 at Low, 2.6 at High, 3.6 at Deadly), and by a quarter
  more for a party that came through the meeting unhurt (`src/balance/expedition.ts`, `REWARD`). The site card says so.
- **Far places.** Beyond about 85 tiles the country holds **great places**: the **buried city** (stone, wood, knowledge, two
  artifacts) and the **sealed vault** (Flux, knowledge, two artifacts). Every world is promised one of each (at about 90 and 110 tiles);
  more appear in the far ring. Their danger is higher still (+0.9 and +1.0).
- **Region decides the beasts** of an old place: cold lands (tundra, taiga, glacier) have **polar bears**; places by water have **giant crabs** (in swarms at the worst) that come up out of the water; elsewhere boars, wolves and bears as before. A danger names what to expect.
- **Cold-land animals** live in the wild: **reindeer** (game for hunters), **snow foxes**, **polar bears**.
- **The sea.** Whales (which come up to blow now and then) and sharks (a fin above the water) cruise in the big water about the camp.
  A shark keeps fishers away from the shore it is near ("Waiting out a shark"). They are only drawn, not saved.

### 3.14 The founding camp (decided and built)
- Laid out to suit its land (`src/settlement/village.ts`): homes about the hearth, the camp open towards water,
  stores to the woods, fields to the open side, and only a short way out between two lamps (a long road to the
  shore was rejected).
- The campfire is a 3×2 cooking hearth. After dark people sit about it, on log seats or the ground, until
  half past ten. Log seats and cooking pots are scenery: no chaos, no fire.

### 3.15 The great beasts and the later rifts (decided and built)
- **Six marked beasts** (`src/game/greatBeasts.ts`, behaviour in `src/settlement/beasts.ts`) arrive unannounced
  from day six or so, one at a time, stay three or four days and wander off. Clicking one shows what it does and
  whether hunters and wardens are to **leave it be** or **hunt it**.
- Mossback overgrows buildings and leaves picking; Pine ridge raises pines over paths and fields (good wood); Old
  oak calms the village and daunts whoever comes close. Burning stag sets fires after dark; Wisp stag leads someone
  off until morning, sometimes back with news of an old place; Lantern stag drops fruit giving food and Flux, with
  a chance of whispers.
- **Hollow** takes from the stores (anchored: stone), **Echo** muddles people (anchored: knowledge), **Silence**
  stills buildings and puts out lamps (anchored: holds chaos down).

## 4. Eras

Ten eras, numbered in Roman numerals (CIV = 104: the Grand Chaos tears through in "year 104" of the final age). Chaos goes through four phases across them.

| # | Era | Theme | Chaos phase | New mechanics |
|---|---|---|---|---|
| I | **Embers** | stone-age bands | Nature | gathering, hunting, paths, warmth |
| II | **Hearth** | first farms | Nature | farming, herding, seasons matter, dirt roads |
| III | **Bronze** | first towns | Society | mining, smelting, trade, faith, **Flux appears** |
| IV | **Iron** | kingdom | Society | **quotas & priorities**, horses, stone roads, bridges |
| V | **Crown** | medieval | Society | guilds, plague, mills, castles |
| VI | **Sail** | exploration, powder | Systems | ships, overseas outposts, banking |
| VII | **Steam** | industrial | Systems | factories, rail, **policy rules (automation)**, pollution |
| VIII | **Current** | electric | Systems | power grid, oil, mass production |
| IX | **Signal** | atomic, information | Reality | autonomous machines, rift-scars, **rule mutations** |
| X | **Threshold** | the Flux age | Reality | Flux engineering, reality anchors, the Ark |

Eras **I–V** are available from the start. **VI–VII** unlock through the Chronicle. **VIII–X** need deeper unlocks and earlier endings.

### 4.0 Advancing (decided and built for I–III)
Eras are entered **by choice** once enough knowledge (spent), people and certain buildings are there:
II needs 18 knowledge, 10 people, 4 tents, 1 totem; III needs 50 knowledge, 14 people, 2 thatched huts,
1 shrine. Each era speeds the Grand Chaos clock by 15%. Newcomers arrive of a morning when there are spare
beds and food for two days. The built roster is in `src/game/resources.ts`; the list below is the long-term
plan.

### 4.1 Buildings by era

**I · Embers**
Campfire (heart of the settlement) · Lean-to · Forager's hut · Woodcutter's camp · Hunting lodge · Spear-fishing spot · Flint knapper · Stockpile · Totem (order) · Scout post

**II · Hearth**
Hut · Field (crop depends on biome: wheat, barley, millet, rice, potato) · Granary · Herder's pen · Clay pit · Kiln · Well · Weaver · Net-fishing dock · Smokehouse · Shrine · Dirt road

**III · Bronze**
Mud-brick house · Copper & tin mine · Smelter · Bronzesmith · Quarry · Irrigation canal · Marketplace · Scribe hall (research) · Temple · Palisade · Barracks · Apiary · Brewery · Stable · **Flux altar** (harvests chaos)

**IV · Iron**
Stone house · Iron mine · Bloomery · Sawmill · Aqueduct · Courthouse (quotas) · Library · Watchtower · Bathhouse · Tavern · Cart depot · Bridge · Stone wall · Stone road

**V · Crown**
Keep / castle · Cathedral · Windmill · Bakery · Tannery · Guild hall · University · Hospital (plague) · Monastery · Harbor · Lighthouse · Market hall

**VI · Sail**
Shipyard · Trading company · Customs house · Bank · Observatory · Printing press · Powder mill · Star fort · Plantation (warm biomes) · Whaling station (cold coast) · Glassworks · Overseas outpost

**VII · Steam**
Coal mine · Foundry · Factory · Steam mill · Railway & station · Tenement · Police station · Newspaper · Canal lock · Ice house · Bureau (policy rules) · Gasworks

**VIII · Current**
Power plant · Hydro dam · Oil well · Refinery · Assembly line · Apartment block · Modern hospital · Radio tower · Highway · Stadium · Electric grid pylons

**IX · Signal**
Reactor · Data center · Research lab · Automated farm · Desalination plant · Airport · Satellite uplink · Arcology · Geothermal plant · **Rift monitor**

**X · Threshold**
Flux reactor · Rift anchor (stabilizes tiles) · Probability engine (rerolls events) · Chaos lattice · Stasis vault · **The Ark** (ending)

**Wonders** (one per run, one per era, picked from 3 offered): e.g. Great Cairn, Hanging Terraces, Colossus, Sky Cathedral, Grand Canal, Iron Bridge, Tesla Spire, Orbital Mirror. Each gives a strong unique effect and score.

**Road tiers:** path (I) → dirt road (II) → stone road (IV) → cobbled (V) → rail (VII) → paved highway (VIII) → maglev (IX) → Flux conduit (X).

### 4.2 Resources

| Tier | Raw | Processed |
|---|---|---|
| I | wood, stone, flint, berries, mushrooms, game, hides, fish, water | tools, smoked meat, furs |
| II | grain, clay, reeds, wool, milk, salt | pottery, bread, cloth, baskets |
| III | copper, tin, honey, olives, grapes, **Flux** | bronze, bricks, beer, wine, oil |
| IV | iron, horses, marble | iron tools, planks, leather, weapons |
| V | herbs, gold | paper, medicine, books, jewelry |
| VI | spices, cotton, sugar, saltpeter, whale oil, sand | glass, gunpowder, textiles, coins |
| VII | coal, ice | steel, machinery, gas |
| VIII | oil, rubber | electricity, fuel, plastics |
| IX | uranium, rare earths | electronics, robotics |
| X | Flux crystals | stabilized Flux, anchors |

**Biome-exclusive resources** (furs, spices, rubber, marble, amber, obsidian, oil…) push you to **expand, build outposts and connect roads**. Roads also carry chaos.

### 4.3 Citizens, needs & roles

**Needs** (the list grows by era; unmet needs produce chaos):
food · water · shelter · *warmth* (cold biomes / winter) · safety · faith & belonging (III) · goods (V) · culture & luxury (VI) · energy (VIII)

**Roles:**
- **I:** forager, woodcutter, hunter, fisher, builder, hauler, knapper, scout
- **II:** farmer, herder, potter, weaver, shaman
- **III:** miner, smith, scribe, priest, merchant, guard
- **IV:** mason, carter, brewer, soldier, magistrate
- **V:** miller, baker, physician, scholar, monk
- **VI:** sailor, shipwright, navigator, banker
- **VII:** engineer, factory worker, rail worker, constable, journalist
- **VIII:** electrician, doctor, teacher, driver
- **IX:** scientist, technician, programmer
- **X:** flux-weaver, rift warden

**Automation progression:**
| Era | Tool | What it does |
|---|---|---|
| I–III | manual | assign individuals or drag role counts |
| IV | **Courthouse → quotas & priorities** | "keep 8 farmers", "builders first" |
| VII | **Bureau → policy rules** | `if food < 50 → +2 farmers` |
| IX | **autonomous machines** | machines replace roles entirely, and can be corrupted by chaos |

---

## 5. Chaos

### 5.1 Sources & sinks
- **Sources:** complexity (buildings × variety, road network size, population), unmet needs, inequality, overexploiting the land, distance from the capital, rigid automation, using Flux.
- **Sinks (order):** totems → shrines → temples → courts → police, festivals, needs met, guards, rift anchors.

### 5.2 Two layers
- **Local chaos:** a heat map per district/chunk. Events trigger where chaos is hot.
- **Global chaos band:**
  ```
  0%        20%            60%          85%      100%
  │STAGNATION│     FLOW     │  TURMOIL   │COLLAPSE│
  │no research│ +innovation  │ events ↑↑  │ cascade│
  ```
  Research runs fastest in **Flow**. Stagnation stops it. Collapse sets off cascading failures.
- **Chaos Clock:** separate and global; counts toward the Grand Chaos.

### 5.3 Flux (from era III)
Flux altars, and later Flux reactors, **harvest chaos hotspots**. Advanced research, wonders and era X tech need Flux. From era III you can **deliberately cause chaos** (sanctioned revolts, controlled burns, festivals of misrule) to farm it.

### 5.4 How chaos escalates
| Phase | Eras | What chaos is | Example events |
|---|---|---|---|
| **Nature** | I–II | random, local | storms, wolf packs, blight, harsh winter, flash flood, wildfire |
| **Society** | III–V | a meter + Flux | unrest, crime, factions (Wardens vs Kindlers), heresy, plague along roads, bandits, strikes |
| **Systems** | VI–VIII | a lever | supply-chain cascades, market crashes, a policy rule looping out of control, industrial accidents, pollution, revolution |
| **Reality** | IX–X | the rules | rift-scars spread across the map, terrain rewrites itself, machines go rogue, **rule mutations** ("this era: roads decay 2× faster, haulers move 2× faster"), the UI glitches |

The visuals escalate too. Calm palette in I–II, small shifts in III–V, distortion in VI–VIII, glitch and displacement shaders in IX–X.

---

### 5.5 First version (decided and built)
- **A balance to steer:** Stagnation below 20% (no knowledge), Flow to 60% (most knowledge), Turmoil to 85%, then Collapse.
- **One meter plus local heat** in 8×8 tile districts; troubles favour hot ones.
- **Events mix:** small ones simply happen; bigger ones break out at a place (see 3.9).
- **Real losses** after the grace period: fire destroys, people are injured, and a second injury before healing kills.
- The level drifts towards a target set by `src/chaos/pressure.ts`; events push it for a while. Numbers live in `src/chaos/`.
- The Grand Chaos clock advances 3.5–8.5% a day (see 6.0). Era-specific phases (5.4) come with eras.

---

## 6. The Grand Chaos

### 6.0 First version (decided and built)
Triggered when the Chaos Clock reaches 100%, or **called down** from the chaos panel once it is half full, for a
higher score. A day of **omens** warns of it, then three trials (lengths in 3.13c) with a short breath between
(`src/chaos/finale.ts`). Ordinary troubles, strangers, great beasts and newcomers stop for the duration.

1. **The Turning:** suits the land. Endless winter (cold), long drought (dry) or deluge (mild and wet). Nothing
   grows, appetites rise, and the hearth eats wood; it also bites people, sets fires or rots food.
2. **The Fracture:** an unrest meter, held down by wardens, priests, shrines and monuments. The angry stop
   working, strike at the hearth and finally walk out. Food can be shared, or an oath sworn on Flux.
3. **The Unmaking:** rifts open about the hearth and drink from it. People are sent, rifts paid shut, wards
   keep them off, Flux feeds the hearth.

**The hearth** (the campfire) has health in the finale, shown over it; builders and idle hands mend it with
wood. It cannot be taken down. A run is lost if it goes out, or if fewer than 3 people remain at any time after
the grace period.

**Endings:** *Ashes* (lost), *Remnant* (came through), *The Edge* (came through with 75% of those mustered and
40% of life since the grace spent in flow). **Score** is itemised on the ending screen (`src/game/score.ts`);
past runs are kept (`src/game/records.ts`).

### 6.1 The long design
Four trials, ~10–15 minutes, each testing one pillar of the run:

1. **The Turning** (Nature): a climate shock tailored to your biomes. Cold regions get endless winter, warm ones drought, wet ones floods.
2. **The Fracture** (Society): factions split, mass unrest, loyalty tested.
3. **The Cascade** (Systems): logistics and automation fail. Roads become the paths chaos travels.
4. **The Unmaking** (Reality): rifts consume tiles and the rules mutate every minute.

**Survive** = keep the Heart (capital) standing and population above a threshold through all four trials. Your era decides which tools you have: an era-IV civilization barely makes it, an era-X civilization can *use* the Unmaking.

### 6.2 Score, in full
`(survivors × era multiplier) + wonders + discoveries + time in Flow + Flux harvested + biome variety`, × entropy-level multiplier, + ending bonus.

### 6.3 Endings, in full
| Ending | Condition | Flavor |
|---|---|---|
| **Ashes** | collapse before or during the Grand Chaos | the world forgets you, but the Chronicle remembers |
| **Remnant** | survived with < 25% of the population | a few embers carried on |
| **The Iron Silence** | survived with chaos suppressed (mostly stagnation) | ordered, safe and frozen forever (bittersweet) |
| **The Edge** | survived while staying in Flow | the "true" balanced ending |
| **Exodus** | evacuated to a distant region by sea or rail (VI+) | the civilization lives on somewhere else |
| **The Ark** | launched the Ark (X) | civilization lost, seed saved; big meta reward |
| **Ascension** *(secret)* | completed the Chaos Lattice (X) + required relics | the civilization becomes chaos |

Each ending gives a unique **Relic** the first time you reach it.

---

## 7. Meta-progression: The Chronicle

A book of past civilizations. Every run becomes a page: seed, origin, map thumbnail, ending, score.

**Currencies:**
- **Echoes:** come from score, spent on upgrades.
- **Relics:** come from endings and milestones. They unlock big things (eras, secret paths).
- **Codex:** a collection of biomes, animals, events and wonders you've seen. Completed pages give small permanent bonuses.

**Upgrade trees:**
- **Heritage:** starting settlers, resources, known techs.
- **Lore:** unlock eras VI–X, new buildings, roles, earlier automation.
- **Origins:** new starting archetypes.
- **Wardens ⟷ Kindlers:** two opposing trees, one for order and one for chaos. Both can be bought, but some nodes exclude each other.
- **Entropy:** optional difficulty modifiers (unlocked after the first survival) that multiply score.

**Origins:**
| Origin | Start | Perk |
|---|---|---|
| Lakefolk *(default)* | lake shore | fishing & farming bonus |
| Highland Clans | hills / mountains | stone and ore bonus, natural defense |
| Steppe Riders | steppe | horses in era I, fast scouts |
| Forest Kin | temperate forest / taiga | wood and hunting bonus, less ecological chaos |
| Shorefolk | coast | fishing, Sail era tech cheaper |
| Dune Wanderers | desert edge | water efficiency, salt trade |
| Frost-born | tundra / taiga | warmth efficiency, fur bonus |

**Ruins:** past civilizations appear as **ruins in future worlds**, with loot and lore. Your own history literally becomes part of the map.

**Design rule:** unlocks should be **sideways** (new options) more often than raw power. A first run should still be fun to play, not a grind.

---

## 8. Threats & conflict
Recommended for v1: **no rival AI civilizations.** Conflict comes from animals, raiders and bandits (spawned by chaos), sea raiders on coasts, factions inside your civilization, and the Grand Chaos. Rival civilizations could come in a later update.

---

## 9. Technical plan (React + Vite + Bun)

### 9.1 Stack
- **Bun** for package management, scripts and `bun test` for the rules. **Vite + React 19 + TypeScript**, with the
  **React Compiler**.
- **PixiJS v8** draws the world. **React DOM** draws the HUD and panels. **Zustand** holds interface state.
- **Web workers** (plain messages) make the ground chunks. **localStorage** keeps the save, past runs, the
  Chronicle, the Codex and settings, all through `src/core/storage.ts`.

### 9.2 Architecture
```
 Main thread                                   Workers
 ┌─────────────────────────────────┐ chunk    ┌──────────────────────┐
 │ World (rules, advanced in steps)│ requests │ chunk worker × N     │
 │ WorldRenderer (Pixi, 60 fps)    │ ───────▶ │ sketch worker × 1    │
 │ React interface (snapshot ≈4 Hz)│ ◀─────── │ ground pixels, plants│
 └─────────────────────────────────┘          └──────────────────────┘
```
- **Rules and drawing are separate.** `World` knows nothing of Pixi or React. The renderer reads it and advances it
  in steps of at most 0.05 s; the interface reads a throttled snapshot (`game/snapshot.ts`).
- **Each system has its own seeded stream**, so a seed always gives the same land, and the same postcards.
- **Ground is drawn once per chunk** into a texture (`render/chunkManager.ts`, `render/chunkView.ts`), repainted only
  when the grid under it changes. Sprites are drawn in pooled batches. Pixel art is made from code (`render/art/`).
- **Content as data:** eras, buildings, resources, biomes, crops and beasts are definitions in `src/content/` and
  `src/game/`; the numbers that decide difficulty are in `src/balance/`.

### 9.3 Layout
```
src/
  atmosphere/  sky, weather, time of day
  audio/       synthesis and music
  balance/     every tuning number: hardship, finale, chaos, village, score
  chaos/       chaos, rifts (outbreaks), the Grand Chaos (finale), troubles, heat
  content/     biomes, palette, terrain, sprite definitions, music, sound effects
  core/        random numbers, storage
  game/        rules as data: eras, resources, research, crops, score, Chronicle, Codex, snapshot
  render/      Pixi renderer, chunk manager, scene, camera, lights, art/ (procedural pixel art)
  settlement/  the World, its daily routines, buildings and grid, people, work, wildlife, postcards, showcase
  ui/          App, game/ (HUD, panels, home screen, Chronicle), gallery/ (sprites, sound, UI kit)
  world/       noise, terrain generation, chunks
  worker/      chunk worker
tests/         rules and generation          scripts/  asset export, release packaging
```

---

## 10. Roadmap

**Built (v0.21):** the world, the settlement, chaos and its rifts, ages I–III, the Grand Chaos with three endings, the
Chronicle (a constellation of lands and memories, two opposing arms), the home screen, the Codex, hardship and Flux
as the fuel of ages and of the end.

**Target:** runs that can reach **age X** (ten ages), so a great deal remains. In this order:

| Next | What |
|---|---|
| **Playtest and tune** | Hardship, the Flux offerings, The Edge's thresholds: all tuned by scripted players only |
| **Ages IV–VI** | New buildings, threats and one Flux-heavy mechanic per age, with Chronicle stars to match |
| **A world that matters** | Stronger biome differences, metal, more starting lands |
| **Ages VII–X** | The rest of the ladder, and the long end of the Grand Chaos |
| **Chronicle extras** | Vows, a draft at the start of a run, deeds, ruins of past runs, relics |

Decided against: **automation** (micromanagement is part of the game). Kept in mind: animals and buildings already
agreed (milk as food, dogs and cats that turn up, a healer's hut that needs no healer), events, powers for artifacts.

---

## 10.1 Direction (reviewed 2026-12-05, updated 2026-12-06)

The game should stay solid and consistent: before adding things, look for the same idea left somewhere else, and
fold the two together. Features may be removed or merged only after the exact list has been shown and approved.

## 11. Decided
- **Desktop only.** **90 minutes** for the longest possible run.
- **Pixel art, combining hand-made and procedural assets** (section 12).

## 12. Art, audio & UI direction (style lab, draft 1)

The live reference is the **Style Lab**: run `bun run dev` and open the World / Sprites / Sound / UI Kit tabs.

### Pixel art
- **Direction: cozy and fitting.** Warm palette, plum outlines, soft shadows, lit windows, chimney smoke.
- **Terrain is smooth:** ground colours blend continuously by climate (`src/content/terrain.ts`), with no speckle or dithering. Water has depth gradients and a foam line.
- **Mountains are structures:** a height field pushed up the screen, lit from the north-west, with cliffs, strata and snow caps.
- **Forests are dense:** clustered by a grove noise field, with thinning edges and clearings. Open biomes get groves.
- **Renderer:** WebGL through PixiJS; the world is drawn outside React.
- **Buildings face the viewer squarely**: a straight front wall and a deep roof seen from above, with no diagonal side walls.
- **Foundations** look like soft packed earth edged with stones, running together with paths.
- **Sky:** day and night (5 real minutes a day), weather by season, lamplight, moving shadows. **Weather and night affect play** (decided).
- **Sky rules** (`src/settlement/conditions.ts`): at night people sleep indoors (the flux-weaver works), herds rest and wolves roam; storms send everyone to shelter; rain, snow, fog and darkness slow walking, less on paving; dawn, dusk and rain make fish leap. Economy modifiers (harvests, damage, danger) come with the economy.
- **Detail levels** (`src/render/detail.ts`): sway, tree shadows and glints are dropped when zoomed out; low detail thins weather and draws at half resolution when zoomed in.
- **Motion uses exponential smoothing** (`smooth` in `src/world/math.ts`) for the camera, turning, pace, chaos and fades, so it feels the same at any frame rate.
- **Sprites are composed in code** with a small painter (`src/render/art/`): buildings, props, plants, citizens and animals. Icons remain hand-authored grids. All sprite pixels come from one palette.
- **Everything alive is animated:** citizens walk in three directions, idle and work; animals walk and graze; birds and butterflies fly; fish swim as shadows and leap.
- **Seasons** change ground colours and plant art (autumn colours, spring blossom, snowy winter).
- **Chaos** tears rift cracks into the terrain (from 45%), then slipping strips, corrupted blocks, colour drift and camera shake.
- **Pipeline:** `bun run export:assets` writes sprite sheets, nature sheets per season, the favicon and every SFX as WAV.

### Audio
- **SFX:** small data definitions (`src/content/sfx.ts`) rendered by our own synth, both at runtime and to WAV, so files can be polished in a DAW and dropped back in.
- **Music:** generative Web Audio, **anchored by one hand-composed motif** (`MOTIF`) that every era replays in its own mode, tempo and instruments (I pentatonic drone and frame drum → IX phrygian synths and FM bells).
- **Chaos changes the music:** detuning, wrong notes, stutters, rotated rhythms, glitch bursts, distortion and tempo wobble, scaling with chaos.
- **Ambience:** procedural wind (stronger in winter), birdsong that thins out as chaos rises, and a sub-bass rumble from Turmoil upward.
- **Recommended later:** a recorded or commissioned main-menu theme and real field recordings (CC0) layered under the procedural ambience.

### UI
- **Fonts:** Jacquard 24 (pixel blackletter) for titles, era names, endings and the logo · Pixelify Sans for the interface · Silkscreen for numbers.
- **Panels:** ink outline + 2 px bevel. Parchment for the Chronicle, void-purple for the Grand Chaos.
- **Event cards have one accent colour per chaos phase:** nature green, society amber, systems blue, reality rift-pink.
- **The UI decays too:** above about 75% chaos, numbers and titles glitch (`--chaos` CSS variable).
- **Logo:** C**ı**V. The dotless ı carries a moving spark: order on both sides, chaos in the middle.
