# Numbers kept inside modules

Module-level constants of the rules and the world generator that are not in `rules.json`, copied from
the source by `scripts/export-rewrite-data.ts`. Numbers written inline in a function body are not here:
the specification names those.

## src/atmosphere/sky.ts

```ts
export const DAY_SECONDS = 300;
const FIXED_HOURS: Record<Exclude<TimeMode, "cycle">, number> = {
    dawn: 6.4,
    noon: 12.5,
    dusk: 19.1,
    night: 23.5,
};
const WEATHER: Record<WeatherKind, Conditions> = {
    clear: sky(0.15, 0, 0, 0, 0, 0.2),
    cloudy: sky(0.75, 0, 0, 0, 0, 0.45),
    rain: sky(0.85, 0.6, 0, 0.15, 0, 0.5),
    storm: sky(1, 1, 0, 0.2, 1, 1),
    snow: sky(0.8, 0, 0.8, 0.2, 0, 0.35),
    fog: sky(0.4, 0, 0, 1, 0, 0.08),
    "violet-storm": sky(1, 0.7, 0, 0.2, 1, 1, 0, 1),
    ashfall: sky(0.85, 0, 0, 0.2, 0, 0.25, 1, 0.15),
    "flux-mist": sky(0.5, 0, 0, 0.8, 0, 0.05, 0, 0.75),
};
const UNNATURAL: WeatherKind[] = ["flux-mist", "ashfall", "violet-storm"];
const UNNATURAL_FROM = 38;
const FORECAST: Record<Season, [WeatherKind, number][]> = {
    spring: [
        ["clear", 4],
        ["cloudy", 3],
        ["rain", 3],
        ["storm", 1],
        ["fog", 1],
    ],
    summer: [
        ["clear", 7],
        ["cloudy", 2],
        ["rain", 1],
        ["storm", 1.2],
    ],
    autumn: [
        ["clear", 3],
        ["cloudy", 3],
        ["rain", 3],
        ["storm", 1],
        ["fog", 2.5],
    ],
    winter: [
        ["clear", 3],
        ["cloudy", 3],
        ["snow", 5],
        ["fog", 1],
    ],
};
const SUN: Record<Season, [number, number]> = {
    spring: [6.2, 19.8],
    summer: [4.6, 21.6],
    autumn: [6.8, 18.8],
    winter: [8.2, 16.6],
};
const USUAL: [number, number] = [6.4, 19.7];
const DAYLIGHT: [number, Rgb][] = [
    [0, [62, 72, 128]],
    [4.5, [70, 80, 136]],
    [6, [196, 148, 166]],
    [7.2, [255, 212, 176]],
    [9, [255, 250, 240]],
    [16, [255, 250, 240]],
    [18, [255, 218, 168]],
    [19.3, [222, 138, 132]],
    [20.6, [112, 96, 156]],
    [22, [62, 72, 128]],
    [24, [62, 72, 128]],
];
```

## src/chaos/bands.ts

```ts
export const BANDS: Band[] = [
    {
        id: "stagnation",
        name: "Stagnation",
        from: 0,
        insight: 0,
        study: 0,
        troubleEvery: null,
        outbreakEvery: null,
        outbreaks: 0,
        summary: "Too quiet. Nobody learns anything new",
    },
    {
        id: "flow",
        name: "Flow",
        from: 20,
        insight: 0.6,
        study: 1,
        troubleEvery: 1.6,
        outbreakEvery: 2.2,
        outbreaks: 1,
        summary: "The sweet spot. Knowledge comes fast, trouble is rare",
    },
    {
        id: "turmoil",
        name: "Turmoil",
        from: 60,
        insight: 0.25,
        study: 0.5,
        troubleEvery: 0.9,
        outbreakEvery: 1.4,
        outbreaks: 2,
        summary: "Restless. Trouble comes often and bites harder",
    },
    {
        id: "collapse",
        name: "Collapse",
        from: 85,
        insight: 0,
        study: 0.5,
        troubleEvery: 0.45,
        outbreakEvery: 0.9,
        outbreaks: 3,
        summary: "Everything is coming apart",
    },
];
```

## src/chaos/chaos.ts

```ts
const BREAKS: OutbreakKind[] = [
    "leak",
    "blight",
    "whispers",
    "embers",
    "timepocket",
    "bloom",
    "hollow",
    "echo",
    "silence",
];
export const ACTIONS: ChaosAction[] = [
    {
        id: "gathering",
        name: "Hold a gathering",
        detail: "Songs by the fire settle people",
        food: 15,
        effect: -12,
        flux: 0,
    },
    {
        id: "misrule",
        name: "Night of misrule",
        detail: "Stir things up on purpose, and catch the Flux",
        food: 15,
        effect: 16,
        flux: 3,
    },
];
```

## src/chaos/events.ts

```ts
export const TROUBLES: Trouble[] = [
    {
        id: "fire",
        weight: 3,
        from: "flow",
        strike: (world) => {
            const building = pickBuilding(world, flammable);

            if (!building) {
                return false;
            }

            world.chaos.ignite(world, building);

            return true;
        },
    },
    {
        id: "blight",
        weight: 2,
        from: "flow",
        strike: (world) => {
            const plot = pickBuilding(world, (building) => Boolean(building.crop && !building.site));

            if (!plot || (!plot.crop!.loads && plot.crop!.growth < 0.2)) {
                return false;
            }

            plot.crop!.loads = 0;
            plot.crop!.growth = 0;
            world.chaos.scar(plot.tx, plot.ty, 0.3);
            world.log("Blight has withered a wheat plot.", "bad");

            return true;
        },
    },
    {
        id: "rot",
        weight: 2,
        from: "flow",
        strike: (world) => {
            const lost = Math.floor(world.loseFood(8 + world.chaos.level * 0.2));

            if (lost < 3) {
                return false;
            }

            world.log(`Damp got into the stores: ${lost} food has rotted.`, "bad");

            return true;
        },
    },
    {
        id: "accident",
        weight: 2,
        from: "flow",
        strike: (world) => {
            const victim = someone(
                world,
                outdoors(world).filter((villager) => villager.working),
            );

            if (!victim) {
                return false;
            }

            world.injure(victim, "had an accident at work");

            return true;
        },
    },
    {
        id: "quarrel",
        weight: 2.5,
        from: "turmoil",
        strike: (world) => {
            const first = someone(world, outdoors(world));
            const second = someone(
                world,
                outdoors(world).filter((villager) => villager !== first),
            );

            if (!first || !second) {
                return false;
            }

            first.sulk(90);
            second.sulk(90);
            world.chaos.stir(3);
            world.log(`${first.name} and ${second.name} have quarrelled and will not work.`, "bad");

            return true;
        },
    },
    {
        id: "rift",
        weight: 2,
        from: "turmoil",
        strike: (world) => {
            const roads = [...world.settlement.roads.keys()];

            if (roads.length < 6) {
                return false;
            }

            const start = world.rng.int(0, roads.length - 4);
            const broken = roads.slice(start, start + 4).filter((tile) => world.settlement.washOut(tile));

            world.chaos.stir(2);
            world.log(`The ground cracked open and swallowed ${broken.length} tiles of road.`, "bad");

            return broken.length > 0;
        },
    },
    {
        id: "beasts",
        weight: 2,
        from: "turmoil",
        strike: (world) => {
            const wolves = world.creatures.some(
                (creature) => creature.species === "wolf" && !creature.deadUntil,
            );
            const victim = someone(world, outdoors(world));

            if (!wolves || !victim || world.rng.chance(world.jobCount("warden") * 0.3)) {
                return false;
            }

            world.injure(victim, "was mauled by a wolf");

            return true;
        },
    },
    {
        id: "inferno",
        weight: 2,
        from: "collapse",
        strike: (world) => {
            const first = pickBuilding(world, flammable);

            if (!first) {
                return false;
            }

            world.chaos.ignite(world, first);

            const second = pickBuilding(world, flammable);

            if (second) {
                world.chaos.ignite(world, second);
            }

            return true;
        },
    },
];
```

## src/chaos/finale.ts

```ts
export const CLIMES: Record<Clime, { name: string; text: string; season: Season; fuel: number }> = {
    winter: {
        name: "The Endless Winter",
        text: "Winter falls out of season and does not lift. Nothing grows, and the water freezes.",
        season: "winter",
        fuel: 1.25,
    },
    drought: {
        name: "The Long Drought",
        text: "The sky bakes. Nothing grows, and timber catches at a spark.",
        season: "summer",
        fuel: 0.75,
    },
    deluge: {
        name: "The Deluge",
        text: "It rains without end, in sheets that drive people indoors. Nothing grows.",
        season: "autumn",
        fuel: 1.25,
    },
};
export const TRIALS: Record<TrialId, { name: string; text: string; counsel: string }> = {
    turning: {
        name: "The Turning",
        text: "The land itself turns against you.",
        counsel: "Keep plenty of wood: the hearth eats it, and dies without. Have food put by.",
    },
    fracture: {
        name: "The Fracture",
        text: "Fear splits your people. The angry stop working, and in time turn on the hearth.",
        counsel: "Wardens, priests and shrines hold unrest down. Share out food when it runs high.",
    },
    unmaking: {
        name: "The Unmaking",
        text: "Rifts tear open about the hearth and drink from it.",
        counsel:
            "Send people to the rifts or pay them shut. Ward stones keep them off. Flux feeds the hearth.",
    },
};
export const DEEDS: Deed[] = [
    {
        id: "share",
        name: "Share out food",
        detail: `${PRICE.shareFood} food a head calms the angry`,
        trial: "fracture",
    },
    {
        id: "oath",
        name: "Swear on the Flux",
        detail: `${PRICE.oathFlux} Flux binds them together again`,
        trial: "fracture",
    },
    {
        id: "kindle",
        name: "Feed the hearth Flux",
        detail: "Flux mends the hearth at once",
        trial: "unmaking",
    },
    {
        id: "shield",
        name: "Raise a Flux shield",
        detail: "Blunts harm to the hearth for a while. Twice a trial at most, dearer the second time",
        trial: "any",
    },
];
```

## src/chaos/heat.ts

```ts
export const DISTRICT = 8;
const BUILT = 0.045;
const PAVED = 0.012;
const STRIPPED = 0.05;
const SOOTHING: Record<string, { strength: number; reach: number }> = {
    campfire: { strength: 0.2, reach: 1 },
    totem: { strength: 0.3, reach: 1 },
    cairn: { strength: 0.5, reach: 2 },
    "great-hall": { strength: 0.7, reach: 2 },
    lantern: { strength: 0.12, reach: 0 },
    well: { strength: 0.12, reach: 0 },
    shrine: { strength: 0.55, reach: 1 },
    temple: { strength: 0.7, reach: 2 },
};
```

## src/chaos/outbreaks.ts

```ts
export const OUTBREAKS: Record<OutbreakKind, OutbreakRules> = {
    leak: {
        name: "Flux leak",
        text: "Raw Flux seeps from a crack in the ground. The air around it hums.",
        pay: { label: "Wall it in", stone: 15 },
        reward: { flux: 3 },
        threat: "Left alone it tears open a second crack",
    },
    blight: {
        name: "Creeping blight",
        text: "Grey rot spreads through the soil. Nothing near it will grow.",
        pay: { label: "Burn offerings", food: 20 },
        reward: { knowledge: 5 },
        threat: "Left alone it takes every crop within reach",
    },
    whispers: {
        name: "Whispering ground",
        text: "Voices rise from nowhere. People who stray close lose their thread.",
        pay: { label: "Feast the fear away", food: 15 },
        reward: { knowledge: 8 },
        threat: "Left alone somebody follows the voices and is gone",
    },
    embers: {
        name: "Ember rift",
        text: "The earth glows from beneath and spits sparks.",
        pay: { label: "Smother it", wood: 25 },
        reward: { flux: 2 },
        threat: "Left alone it sets buildings alight",
    },
    timepocket: {
        name: "Time pocket",
        text: "It is winter in one patch of ground. People who step inside grow slow and cold.",
        pay: { label: "Burn it warm", wood: 20 },
        reward: { flux: 2, knowledge: 6 },
        threat: "Left alone it freezes every crop within reach",
        anchor: "Crops inside grow three times as fast, in any season",
    },
    bloom: {
        name: "Wild bloom",
        text: "Growth gone mad: caps taller than a child push up through the paving.",
        pay: { label: "Cut it back", food: 15 },
        reward: { flux: 2, knowledge: 4 },
        threat: "Left alone it swallows the roads about it",
        anchor: "Foragers gather from it without end, winter too",
    },
    hollow: {
        name: "Hollow",
        text: "A pit with no bottom, and stones hanging in the air above it. Things stored nearby go missing.",
        pay: { label: "Fill it in", stone: 20 },
        reward: { flux: 2, knowledge: 3 },
        threat: "Left alone it swallows a good share of the stores",
        anchor: "Gives up stone, a load at a time",
    },
    echo: {
        name: "Echo",
        text: "People near it are walked beside by thin copies of themselves, and lose track of which is which.",
        pay: { label: "Drum them away", food: 15 },
        reward: { knowledge: 10 },
        threat: "Left alone those caught in it forget which of them they are",
        anchor: "The doubles can be questioned: knowledge, steadily",
    },
    silence: {
        name: "Silence",
        text: "Colour and sound drain out of a patch of the village. Lamps die and work stops.",
        pay: { label: "Light it up", wood: 20 },
        reward: { flux: 2 },
        threat: "Left alone it spreads its hush over everything near",
        anchor: "Held small and still, it keeps chaos low",
    },
    strangers: {
        name: "Strangers at the edge",
        text: "Two travellers, thin and wary, wait to be asked in.",
        pay: { label: "Take them in", food: 15 },
        reward: {},
        threat: "Ignored, they move on",
        visit: true,
    },
};
export const SKILL: Partial<Record<Job, number>> = {
    warden: 1,
    priest: 1.25,
    "flux-weaver": 1,
    idle: 0.45,
};
const COMPASS = ["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"];
```

## src/chaos/pressure.ts

```ts
const CALMING: Record<string, { each: number; most: number }> = {
    campfire: { each: 3, most: 2 },
    totem: { each: 4, most: 2 },
    lantern: { each: 1.1, most: 8 },
    well: { each: 2, most: 3 },
    shrine: { each: 7, most: 5 },
    temple: { each: 13, most: 2 },
    cairn: { each: 6, most: 1 },
    "great-hall": { each: 10, most: 1 },
};
```

## src/settlement/beasts.ts

```ts
const FIRST_AFTER = DAY_SECONDS * 3.2;
const EVERY = DAY_SECONDS;
const FIRST_GREAT = DAY_SECONDS * 5.5;
const GREAT_APART: [number, number] = [2, 3.5];
const ROVE = DAY_SECONDS * 0.15;
const GONE = 38;
const MOST: Record<GrowthKind, number> = { moss: 6, pine: 14, fruit: 5 };
const LEAVINGS: Record<GrowthKind, { every: number; left: number; days: number }> = {
    moss: { every: DAY_SECONDS * 0.18, left: 3, days: 2 },
    pine: { every: DAY_SECONDS * 0.14, left: 2, days: 6 },
    fruit: { every: DAY_SECONDS * 0.3, left: 1, days: 1.5 },
};
const VOICES = 0.12;
```

## src/settlement/conditions.ts

```ts
const PAVED_SHARE = 0.35;
export const CALM: Conditions = {
    night: false,
    twilight: false,
    storm: false,
    ash: false,
    violet: false,
    pace: 1,
    pavedPace: 1,
    leaping: 1,
    birds: true,
    butterflies: true,
    title: "Fair weather",
    notes: ["Everyone is at work"],
};
```

## src/settlement/current.ts

```ts
const SAVE_KEY = "civ.save.v1";
```

## src/settlement/expedition.ts

```ts
const USUAL: Record<SiteKind, Threat> = {
    ruin: "beasts",
    barrow: "chaos",
    camp: "beasts",
    stones: "exposure",
    grove: "chaos",
    city: "beasts",
    vault: "chaos",
};
const THREATS: Threat[] = ["beasts", "exposure", "chaos"];
const BEASTS: Record<Region, string[]> = {
    plain: ["a boar", "a pack of wolves", "something large that hunts"],
    cold: ["a lone wolf", "a pack of wolves", "a great white bear"],
    coast: ["a giant crab", "a scuttling pack of crabs", "a swarm of giant crabs"],
};
const NAMES: Record<Threat, string[]> = {
    beasts: BEASTS.plain,
    exposure: ["a hard night in the open", "bitter weather", "a long hungry march"],
    chaos: ["restless shapes", "twisted things", "something that should not be"],
};
```

## src/settlement/fish.ts

```ts
const LEAP_SECONDS = 0.9;
const LEAP_LENGTH = 24;
export const LEAP_HEIGHT = 15;
export const SPLASH_SECONDS = 0.45;
export const RIPPLE_SECONDS = 1.1;
```

## src/settlement/fog.ts

```ts
export const FOG_CELL = 8;
```

## src/settlement/navigation.ts

```ts
const DENSE_FOREST = 9;
const ROAD_COST = 0.7;
const TREE_COST = 0.55;
const HILL_COST = 0.35;
const NEIGHBOURS = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
] as const;
const POCKET = 160;
const GAPS = [
    [0, 0],
    [-5, -4],
    [5, -4],
    [-5, 4],
    [5, 4],
] as const;
```

## src/settlement/people.ts

```ts
const GATHER_SECONDS = 15;
const SEARCH_SECONDS = 25;
const GATHERS: Job[] = ["woodcutter", "stonecutter", "forager", "farmer", "fisher", "hunter", "flux-weaver"];
const PATIENCE = 60;
const NIGHT_JOBS: Job[] = ["flux-weaver", "explorer"];
export const NAMES = [
    "Aldo",
    "Brida",
    "Cai",
    "Edda",
    "Garrit",
    "Ilse",
    "Kerr",
    "Linnet",
    "Odo",
    "Sela",
    "Torin",
    "Ysolde",
    "Ada",
    "Bram",
    "Cleo",
    "Dara",
    "Edric",
    "Fenn",
    "Greta",
    "Hale",
    "Iris",
    "Joren",
    "Kaia",
    "Lior",
    "Mara",
    "Nils",
    "Orla",
    "Perrin",
    "Quin",
    "Rhea",
    "Soren",
    "Tamsin",
    "Ulf",
    "Vera",
    "Wren",
    "Yara",
];
```

## src/settlement/sea.ts

```ts
export const BREACH_SECONDS = 3;
const SPEED: Record<SeaKind, number> = { whale: 9, shark: 13 };
export const SHARK_ALARM = 12;
```

## src/settlement/settlement.ts

```ts
export const TURNS: Facing4[] = ["s", "w", "n", "e"];
const FOREVER = Number.MAX_SAFE_INTEGER;
const SIDEWAYS: Facing4[] = ["w", "e"];
const CROWN = [-7, 0, 7].flatMap((dx) => [1, 10, 21].map((up): [number, number] => [dx, up]));
const LINK_REACH = 8;
```

## src/settlement/sites.ts

```ts
export const SITES: Record<SiteKind, { name: string; about: string; promise: string }> = {
    ruin: {
        name: "Fallen hall",
        about: "Dressed stone nobody here knows how to cut, half swallowed by the ground.",
        promise: "An artifact, stone, and something to learn",
    },
    barrow: {
        name: "Barrow",
        about: "A long mound with a stone door that stands a little open.",
        promise: "An artifact and raw Flux",
    },
    camp: {
        name: "Abandoned camp",
        about: "Somebody left in a hurry and never came back for any of it.",
        promise: "Wood and food",
    },
    stones: {
        name: "Standing stones",
        about: "A ring of marked stones. The marks mean something.",
        promise: "Much knowledge",
    },
    grove: {
        name: "Overgrown garden",
        about: "Beds gone wild, with things growing that nobody planted for years.",
        promise: "Seed of a crop you do not grow",
    },
    city: {
        name: "Buried city",
        about: "Streets of dressed stone going down into the earth, far bigger than any hall.",
        promise: "Much stone, wood and knowledge, and two artifacts",
    },
    vault: {
        name: "Sealed vault",
        about: "A door of metal nobody here could make, shut and humming faintly.",
        promise: "Raw Flux, knowledge and two artifacts",
    },
};
export const CLEARING_REACH = 90;
export const CLEARING_SECONDS = 32;
export const SALVAGE: Record<SiteKind, { resource: "wood" | "stone"; amount: number }> = {
    ruin: { resource: "stone", amount: 14 },
    barrow: { resource: "stone", amount: 10 },
    stones: { resource: "stone", amount: 12 },
    camp: { resource: "wood", amount: 10 },
    grove: { resource: "wood", amount: 6 },
    city: { resource: "stone", amount: 30 },
    vault: { resource: "stone", amount: 12 },
};
const PROMISED: [SiteKind, number][] = [
    ["ruin", 38],
    ["camp", 34],
    ["barrow", 58],
    ["grove", 52],
    ["ruin", 72],
    ["city", 90],
    ["vault", 110],
];
const GREAT: SiteKind[] = ["city", "city", "vault"];
const SPREAD = 36;
const FARTHEST = 6;
```

## src/settlement/terrainMap.ts

```ts
const PROBES = [
    [0.5, 0.5],
    [0.2, 0.2],
    [0.8, 0.2],
    [0.2, 0.8],
    [0.8, 0.8],
] as const;
```

## src/settlement/tiles.ts

```ts
const OFFSET = 1 << 20;
const SPAN = 1 << 21;
```

## src/settlement/travel.ts

```ts
const LEG = 22;
```

## src/settlement/village.ts

```ts
const BUILDABLE: BiomeId[] = ["grassland", "forest", "savanna", "steppe", "taiga"];
const WATER: BiomeId[] = ["lake", "shallows", "ocean", "deepOcean"];
const SIDES: Record<Side, [number, number]> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };
const OPPOSITE: Record<Side, Side> = { n: "s", e: "w", s: "n", w: "e" };
const SLOTS = {
    north: { at: [-1, -7], facing: "s", sides: "n" },
    northWest: { at: [-8, -5], facing: "s", sides: "nw" },
    northEast: { at: [6, -5], facing: "s", sides: "ne" },
    west: { at: [-9, 0], facing: "e", sides: "w" },
    east: { at: [8, 0], facing: "w", sides: "e" },
    southWest: { at: [-8, 5], facing: "e", sides: "sw" },
    southEast: { at: [6, 5], facing: "w", sides: "se" },
} as const;
const STORE_SLOTS: Record<Side, Slot[]> = {
    w: ["west", "northWest", "southWest"],
    e: ["east", "northEast", "southEast"],
    n: ["northEast", "northWest", "north"],
    s: ["southEast", "southWest"],
};
const FIELDS: Record<Side, [number, number][]> = {
    n: [
        [-7, -12],
        [2, -12],
    ],
    s: [
        [-7, 9],
        [2, 9],
    ],
    e: [
        [13, -3],
        [13, 2],
    ],
    w: [
        [-17, -3],
        [-17, 2],
    ],
};
const MEADOW: Lean = { water: 2, woods: 1, mountains: 3.5 };
const APART = 45;
```

## src/settlement/walker.ts

```ts
const PACE_RATE = 8;
const TURN_RATE = 10;
```

## src/settlement/wildlife.ts

```ts
export const SPECIES: Record<string, Species> = {
    deer: {
        speed: 22,
        size: "small",
        herd: [3, 5],
        habitat: ["forest", "grassland", "taiga", "savanna"],
        roam: 7,
        keeps: 3,
        shy: 4,
        sleeps: "night",
        meat: 10,
        years: 22,
    },
    sheep: {
        speed: 9,
        size: "small",
        herd: [4, 6],
        habitat: ["grassland", "hills", "steppe"],
        roam: 4,
        keeps: 2,
        shy: 0,
        sleeps: "night",
        meat: 8,
        years: 24,
    },
    // Boar root about at dusk and through the night, and doze at midday.
    boar: {
        speed: 16,
        size: "large",
        herd: [1, 2],
        habitat: ["forest", "savanna"],
        roam: 5,
        keeps: 3,
        shy: 0,
        sleeps: [10, 16],
        meat: 12,
        years: 20,
    },
    wolf: {
        speed: 28,
        size: "small",
        herd: [2, 4],
        habitat: ["taiga", "forest", "tundra"],
        roam: 11,
        keeps: 2,
        shy: 0,
        sleeps: "day",
        meat: 4,
        years: 20,
    },
    hare: {
        speed: 32,
        size: "small",
        herd: [1, 2],
        habitat: ["grassland", "steppe", "hills"],
        roam: 6,
        keeps: 5,
        shy: 5,
        sleeps: [11, 15.5],
        meat: 3,
        years: 12,
    },
    mammoth: {
        speed: 11,
        size: "large",
        herd: [2, 3],
        habitat: ["tundra", "taiga", "steppe"],
        roam: 9,
        keeps: 4,
        shy: 0,
        sleeps: [0, 4.5],
        meat: 30,
        years: 40,
    },
    reindeer: {
        speed: 20,
        size: "small",
        herd: [3, 6],
        habitat: ["tundra", "taiga"],
        roam: 8,
        keeps: 3,
        shy: 5,
        sleeps: "night",
        meat: 12,
        years: 20,
    },
    snowfox: {
        speed: 26,
        size: "small",
        herd: [1, 2],
        habitat: ["tundra", "taiga", "glacier"],
        roam: 8,
        keeps: 2,
        shy: 9,
        sleeps: "day",
        meat: 3,
        years: 8,
    },
    polarbear: {
        speed: 14,
        size: "large",
        herd: [1, 1],
        habitat: ["tundra", "glacier"],
        roam: 6,
        keeps: 1,
        shy: 0,
        sleeps: "night",
        meat: 24,
        years: 30,
    },
    chicken: {
        speed: 12,
        size: "small",
        herd: [5, 5],
        habitat: ["grassland"],
        roam: 2,
        keeps: 2,
        shy: 0,
        sleeps: "night",
        meat: 2,
        years: 16,
    },
};
const BY_BIOME: Partial<Record<BiomeId, string[]>> = {
    forest: ["deer", "boar", "hare", "deer", "wolf"],
    taiga: ["wolf", "deer", "hare", "mammoth", "reindeer", "reindeer", "snowfox"],
    grassland: ["deer", "hare", "sheep", "hare"],
    savanna: ["deer", "boar"],
    steppe: ["hare", "sheep"],
    hills: ["hare", "boar", "sheep"],
    tundra: ["mammoth", "wolf", "reindeer", "reindeer", "snowfox", "polarbear"],
    glacier: ["polarbear", "snowfox"],
};
const GAME = ["deer", "boar", "hare", "mammoth", "reindeer"];
export const SAVAGE = ["wolf", "boar", "mammoth"];
const ROTS = DAY_SECONDS * 1.5;
const OLD_MEAT = 0.6;
export const LIES = { body: DAY_SECONDS * 2, bones: DAY_SECONDS };
const CELL = 22;
const NEAR = 2;
```

## src/settlement/work.ts

```ts
const REACH = 34;
export const YIELD = { wood: 3, stone: 3, berries: 3, fish: 2, grain: 4, flux: 1 };
const SIGNPOST_REACH = 6;
const ORDER_REACH = 70;
const ARMFUL = 8;
const REGROWTH = { tree: 4 * DAY_SECONDS, rock: 9 * DAY_SECONDS, bush: DAY_SECONDS };
const GAME_RETURNS = 7 * DAY_SECONDS;
const DRAWING = 26;
const CARRY = 4;
const MATERIALS = ["wood", "stone"] as const;
const REMOVAL = { name: "road", work: 1.4, cost: { wood: 0, stone: 0 } };
```

## src/settlement/world.ts

```ts
const MAX_PARTY = 4;
const WATERS = ["lake", "shallows", "ocean", "deepOcean"];
const START_SIGHT = 30;
const BUILDING_SIGHT = 14;
const PERSON_SIGHT = 8;
const SCOUT_SIGHT = 13;
const SURVEY_RADIUS = 40;
const SURVEY_AT_ONCE = 16;
const SURVEY_PER_STEP = 24;
const FOUNDERS: Job[] = [
    "woodcutter",
    "woodcutter",
    "forager",
    "forager",
    "farmer",
    "fisher",
    "builder",
    "stonecutter",
];
```

## src/world/chunk.ts

```ts
export const CHUNK_PX = CHUNK * TILE;
const CLIFF: Rgb = [64, 50, 78];
export const SKETCH_BLOCK = 4;
```

## src/world/lakes.ts

```ts
const SPACING = 34;
export const SHORE_REACH = 6;
const LOWEST = 0.06;
const HIGHEST = 0.38;
```

## src/world/land.ts

```ts
export const ROCK_LINE = 0.56;
export const LEVEL_GROUND = 0.44;
const STEEPEST_WALK = 0.07;
```

## src/world/noise.ts

```ts
const SKEW = 0.5 * (Math.sqrt(3) - 1);
const UNSKEW = (3 - Math.sqrt(3)) / 6;
const GRADIENTS = new Float32Array([1, 1, -1, 1, 1, -1, -1, -1, 1, 0, -1, 0, 0, 1, 0, -1]);
```

## src/world/relief.ts

```ts
export const MAX_LIFT = 72;
```

## src/world/sampler.ts

```ts
const STEP = 4;
const PADDING = 3;
const EXTRA = ["variation", "grain", "rift"] as const;
const CHANNELS = [...FIELD_NAMES, ...EXTRA];
const CHANNEL = Object.fromEntries(CHANNELS.map((name, index) => [name, index])) as Record<
    (typeof CHANNELS)[number],
    number
>;
const ROWS_ABOVE = 4;
const MARGIN = 2;
```

## src/world/terrain.ts

```ts
const GROUND_RGB: Record<Season, GroundPalette> = {
    spring: toPalette(GROUND.spring),
    summer: toPalette(GROUND.summer),
    autumn: toPalette(GROUND.autumn),
    winter: toPalette(GROUND.winter),
};
const WATER_RGB = Object.fromEntries(
    Object.entries(WATER).map(([key, hex]) => [key, hexToRgb(hex)]),
) as Record<keyof typeof WATER, Rgb>;
const ROCK_RGB = Object.fromEntries(Object.entries(ROCK).map(([key, hex]) => [key, hexToRgb(hex)])) as Record<
    keyof typeof ROCK,
    Rgb
>;
const FOREST_FLOOR: Rgb = [44, 74, 52];
const BLEND = 0.04;
```

## src/world/vegetation.ts

```ts
export const SPOT_WIDTH = 13;
export const SPOT_HEIGHT = 10;
const TREES: Partial<Record<PlantKind, true>> = { oak: true, pine: true, palm: true, jungle: true };
```

## src/world/water.ts

```ts
const MELT = 1.5;
const LAKE_FOAM = 0.32;
```

## src/world/worldgen.ts

```ts
export const TILE = 16;
export const CHUNK = 32;
export const SEA_LEVEL = 0;
export const BEACH_LEVEL = 0.035;
export const HILL_LEVEL = 0.4;
export const MOUNTAIN_LEVEL = 0.62;
const INLAND_FLOOR = 0.068;
export const ICE_TEMPERATURE = 0.12;
export const SHOWCASE_SEED = "civ:every-building";
export const CLIMATE = { frozen: 0.14, cold: 0.32, temperate: 0.64 };
export const FIELD_NAMES = ["elevation", "temperature", "moisture", "lake", "rare", "grove"] as const;
```
