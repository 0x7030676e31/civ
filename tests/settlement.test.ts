import { beforeAll, describe, expect, test } from "bun:test";
import { findPath, standingTrees, walkCost } from "../src/settlement/navigation";
import { doorOf, footprintAt, placementOf } from "../src/settlement/settlement";
import { tileOf, type Tile } from "../src/settlement/tiles";
import { World } from "../src/settlement/world";

let world: World;

beforeAll(() => {
    world = new World("civ");
});

/** The first tile around the village site that satisfies a condition. */
function search(accept: (tile: Tile) => boolean): Tile {
    for (let radius = 0; radius < 120; radius++) {
        for (let dy = -radius; dy <= radius; dy++) {
            for (let dx = -radius; dx <= radius; dx++) {
                const tile = { tx: world.site.tx + dx, ty: world.site.ty + dy };

                if (accept(tile)) {
                    return tile;
                }
            }
        }
    }

    throw new Error("no such tile near the village");
}

describe("founding camp", () => {
    test("has somewhere to sleep, store and farm, all reached by road", () => {
        const types = [...world.settlement.buildings.values()].map((building) => building.type);

        for (const needed of ["campfire", "storehouse", "hide-tent", "crop-plot"]) {
            expect(types).toContain(needed);
        }

        expect(world.villagers.length).toBe(8);

        for (const building of world.settlement.buildings.values()) {
            expect(world.settlement.isConnected(building)).toBe(true);
        }
    });
});

describe("founding", () => {
    test("finds room for the whole village even on awkward seeds", () => {
        expect(new World("27g0x").settlement.buildings.size).toBeGreaterThanOrEqual(10);
    });
});

describe("grid rules", () => {
    test("buildings cannot overlap each other or stand on water", () => {
        const [first] = world.settlement.buildings.values();

        expect(world.settlement.build("cottage", first!)).toBeNull();

        const water = search((tile) => world.terrain.at(tile.tx, tile.ty).water);

        expect(world.settlement.build("lantern", footprintAt("lantern", water))).toBeNull();
        expect(world.settlement.pave([water])).toBe(0);
    });

    test("structures bring their foundation, which stays when they are removed", () => {
        const spot = search((tile) =>
            world.settlement.canBuild({ ...footprintAt("cottage", tile), height: 3 }, "cottage"),
        );
        const cottage = world.settlement.build("cottage", footprintAt("cottage", spot));

        expect(world.settlement.hasFoundation(cottage!.tx, cottage!.ty)).toBe(true);
        expect(placementOf("campfire")).toBe("ground");

        const door = doorOf(cottage!);

        expect(world.settlement.entrancesOnto(door.tx, door.ty)).toContain(cottage!);
        world.settlement.demolish(cottage!.tx, cottage!.ty);
        expect(world.settlement.hasFoundation(cottage!.tx, cottage!.ty)).toBe(true);
        expect(world.settlement.build("cottage", cottage!)).not.toBeNull();
    });

    test("street items need paving and do not block the way", () => {
        const bare = search(
            (tile) =>
                world.settlement.canBuildOn(tile.tx, tile.ty, "campfire") &&
                !world.settlement.hasPathBy(tile.tx, tile.ty),
        );

        expect(world.settlement.build("lantern", footprintAt("lantern", bare))).toBeNull();
        expect(world.settlement.lay([bare])).toBe(1);

        const lantern = world.settlement.build("lantern", footprintAt("lantern", bare));

        expect(lantern).not.toBeNull();
        expect(walkCost(world.settlement, "small")(bare.tx, bare.ty)).toBeLessThan(1);
    });

    test("laying a road fells the trees on its tile, and removing it leaves the ground clear", () => {
        const wooded = search(
            (tile) =>
                world.settlement.canPave(tile.tx, tile.ty) &&
                !world.settlement.hasRoad(tile.tx, tile.ty) &&
                standingTrees(world.settlement, tile.tx, tile.ty) > 0,
        );

        expect(world.settlement.pave([wooded])).toBe(1);
        expect(standingTrees(world.settlement, wooded.tx, wooded.ty)).toBe(0);
        expect(world.settlement.demolish(wooded.tx, wooded.ty)).toBe(true);
        expect(standingTrees(world.settlement, wooded.tx, wooded.ty)).toBe(0);
    });

    test("large animals stay out of dense forest, which only slows everyone else", () => {
        const deep = search((tile) => {
            const large = walkCost(world.settlement, "large")(tile.tx, tile.ty);
            const small = walkCost(world.settlement, "small")(tile.tx, tile.ty);

            return large === Infinity && small !== Infinity;
        });

        expect(walkCost(world.settlement, "small")(deep.tx, deep.ty)).toBeGreaterThanOrEqual(1);
    });

    test("paths never cut a blocked corner", () => {
        const wall = new Set(["1,0"]);
        const path = findPath({ tx: 0, ty: 0 }, { tx: 1, ty: 1 }, (tx, ty) =>
            wall.has(`${tx},${ty}`) ? Infinity : 1,
        );

        expect(path).toEqual([
            { tx: 0, ty: 1 },
            { tx: 1, ty: 1 },
        ]);
    });
});

/** Runs the rules forward by a number of seconds. */
function pass(village: World, seconds: number, step = 0.1) {
    for (let i = 0; i < seconds / step; i++) {
        village.update(step);
    }
}

describe("economy", () => {
    test("people gather, carry and store what they find", () => {
        const village = new World("civ");
        const before = { ...village.stock };
        const carried = new Set<string>();

        for (let i = 0; i < 2200; i++) {
            village.update(0.1);

            for (const { load } of village.villagers) {
                if (load) {
                    carried.add(load.resource);
                }
            }
        }

        expect(village.stock.wood).toBeGreaterThan(before.wood + 10);
        expect(carried).toContain("wood");
        expect(carried).toContain("grain");
    });

    test("builders carry the materials to a site and put the building up", () => {
        const village = new World("civ");
        const spot = search((tile) =>
            village.settlement.canBuild({ ...footprintAt("hide-tent", tile), height: 3 }, "hide-tent"),
        );
        const stored = village.stock.wood;
        const tent = village.place("hide-tent", footprintAt("hide-tent", spot))!;

        expect(tent.site).toBeDefined();
        expect(village.stock.wood).toBe(stored);
        expect(village.available.wood).toBe(stored - 10);

        // Nobody else adds to the wood, so what leaves the store is what went into the tent.
        village.changeJob("woodcutter", -1);
        village.changeJob("woodcutter", -1);
        village.sky.timeMode = "noon";
        village.sky.weatherMode = "clear";
        pass(village, 150);

        expect(tent.site).toBeUndefined();
        expect(village.stock.wood).toBeLessThanOrEqual(stored - 10 + 6);
    });

    test("nothing is begun without the materials, and pulling down returns half", () => {
        const village = new World("civ");
        const spot = search((tile) =>
            village.settlement.canBuild({ ...footprintAt("temple", tile), height: 3 }, "temple"),
        );

        expect(village.place("temple", footprintAt("temple", spot))).toBeNull();

        const store = village.settlement.finished("storehouse")[0]!;
        const wood = village.stock.wood;

        village.demolish(store.tx, store.ty);
        expect(village.stock.wood).toBe(wood);
        village.razeOn(store, 1000);
        expect(village.stock.wood).toBe(wood + 15);
    });

    test("job numbers move people to and from the unassigned", () => {
        const village = new World("civ");

        expect(village.changeJob("hunter", 1)).toBe(false);
        expect(village.changeJob("woodcutter", -1)).toBe(true);
        expect(village.jobCount("idle")).toBe(1);
        expect(village.changeJob("hunter", 1)).toBe(true);
        expect(village.jobCount("hunter")).toBe(1);
    });

    test("nobody leaves during the grace period, and the hungry do leave after it", () => {
        const village = new World("civ");

        const starve = () => {
            Object.assign(village.stock, { berries: 0, grain: 0, fish: 0, meat: 0 });
        };

        for (const villager of village.villagers) {
            villager.assign("idle");
        }

        for (let i = 0; i < 600; i++) {
            starve();
            village.update(1);
        }

        expect(village.villagers.length).toBe(8);

        village.elapsed = 6 * 300;

        for (let i = 0; i < 600; i++) {
            starve();
            village.update(1);
        }

        expect(village.villagers.length).toBeLessThan(8);
    });

    test("a saved game comes back as it was", () => {
        const village = new World("civ");

        pass(village, 90);
        village.assign(village.villagers[0]!.id, "hunter");

        const saved = JSON.parse(JSON.stringify(village.save()));
        const loaded = new World(saved.seed, saved);

        expect(loaded.stock).toEqual(village.stock);
        expect(loaded.elapsed).toBe(village.elapsed);
        expect(loaded.villagers.map((entry) => [entry.name, entry.job])).toEqual(
            village.villagers.map((entry) => [entry.name, entry.job]),
        );

        // The order in which tiles are remembered does not matter.
        const comparable = (world: World) => {
            const data = JSON.parse(JSON.stringify(world.settlement.toData()));

            for (const tiles of [data.roads, data.foundations, data.cleared]) {
                tiles.sort();
            }

            return data;
        };

        expect(comparable(loaded)).toEqual(comparable(village));
    });
});

describe("weather and night", () => {
    /** Runs a fresh world under one fixed sky and reports how it ends up. */
    function live(time: "noon" | "night", weather: "clear" | "storm" | "snow", seconds: number) {
        const village = new World("civ");

        village.sky.timeMode = time;
        village.sky.weatherMode = weather;
        village.villagers[0]!.assign("flux-weaver");
        pass(village, seconds, 0.05);

        return village;
    }

    const indoors = (village: World) => village.villagers.filter((villager) => villager.indoors).length;

    test("people are out by day, and go home to sleep at night", () => {
        expect(indoors(live("noon", "clear", 60))).toBe(0);

        const village = live("night", "clear", 90);

        expect(village.conditions.night).toBe(true);
        expect(indoors(village)).toBeGreaterThanOrEqual(6);
        expect(village.villagers[0]!.indoors).toBeNull();
        expect(
            village.creatures
                .filter((creature) => ["sheep", "chicken", "deer"].includes(creature.species))
                .filter((creature) => !creature.marked)
                .every((creature) => creature.resting),
        ).toBe(true);
    });

    test("a storm sends everyone to shelter, and they come out afterwards", () => {
        const village = live("noon", "storm", 90);

        expect(indoors(village)).toBeGreaterThanOrEqual(7);

        village.sky.weatherMode = "clear";
        pass(village, 20, 0.05);

        expect(indoors(village)).toBe(0);
    });

    test("snow slows walking, less so on roads", () => {
        const { conditions } = live("noon", "snow", 20);

        expect(conditions.pace).toBeLessThan(0.75);
        expect(conditions.pavedPace).toBeGreaterThan(conditions.pace);
    });
});

describe("life", () => {
    test("nobody ever walks onto water, cliffs or buildings, and people do get to work", () => {
        const worked = new Set<string>();
        const trespass: string[] = [];

        for (let step = 0; step < 4000; step++) {
            world.update(0.05);

            for (const villager of world.villagers) {
                if (villager.working) {
                    worked.add(villager.job);
                }
            }

            for (const { walker } of [...world.villagers, ...world.creatures]) {
                const { tx, ty } = tileOf(walker.x, walker.y);
                const terrain = world.terrain.at(tx, ty);

                if (terrain.water || terrain.steep || world.settlement.obstacleAt(tx, ty)) {
                    trespass.push(`${tx},${ty}`);
                }
            }

            for (const fish of world.fish) {
                expect(world.terrain.isOpenWater(fish.x, fish.y) || fish.leap !== null).toBe(true);
            }
        }

        expect(trespass).toEqual([]);
        expect(worked.size).toBeGreaterThanOrEqual(4);
    });
});
