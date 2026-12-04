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

describe("starting village", () => {
    test("places every building and connects the doors by road", () => {
        const buildings = [...world.settlement.buildings.values()];

        expect(buildings.length).toBe(19);

        for (const building of buildings) {
            expect(world.settlement.isConnected(building)).toBe(true);
        }
    });
});

describe("founding", () => {
    test("finds room for the whole village even on awkward seeds", () => {
        expect(new World("27g0x").settlement.buildings.size).toBe(19);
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
        const [cottage] = [...world.settlement.buildings.values()].filter(
            (entry) => entry.type === "cottage",
        );

        expect(world.settlement.hasFoundation(cottage!.tx, cottage!.ty)).toBe(true);
        expect(placementOf("campfire")).toBe("ground");

        const door = doorOf(cottage!);

        expect(world.settlement.entrancesOnto(door.tx, door.ty)).toContain(cottage!);
        world.settlement.demolish(cottage!.tx, cottage!.ty);
        expect(world.settlement.hasFoundation(cottage!.tx, cottage!.ty)).toBe(true);
        expect(world.settlement.build("cottage", cottage!)).not.toBeNull();
    });

    test("street items need paving and do not block the way", () => {
        const bare = search((tile) => world.settlement.canBuildOn(tile.tx, tile.ty, "campfire"));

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

describe("weather and night", () => {
    /** Runs a fresh world under one fixed sky and reports how it ends up. */
    function live(time: "noon" | "night", weather: "clear" | "storm" | "snow", seconds: number) {
        const village = new World("civ");

        village.sky.timeMode = time;
        village.sky.weatherMode = weather;

        for (let step = 0; step < seconds * 20; step++) {
            village.update(0.05, weather === "snow" ? "winter" : "summer");
        }

        return village;
    }

    const indoors = (village: World) => village.villagers.filter((villager) => villager.indoors).length;

    test("people are out by day, and go home to sleep at night", () => {
        expect(indoors(live("noon", "clear", 60))).toBe(0);

        const village = live("night", "clear", 90);

        expect(village.conditions.night).toBe(true);
        expect(indoors(village)).toBeGreaterThanOrEqual(9);
        expect(village.villagers.find((villager) => villager.role === "flux-weaver")!.indoors).toBeNull();
        expect(
            village.creatures.every((creature) => creature.resting === (creature.species !== "wolf")),
        ).toBe(true);
    });

    test("a storm sends everyone to shelter, and they come out afterwards", () => {
        const village = live("noon", "storm", 90);

        expect(indoors(village)).toBeGreaterThanOrEqual(10);

        village.sky.weatherMode = "clear";

        for (let step = 0; step < 400; step++) {
            village.update(0.05, "summer");
        }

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
            world.update(0.05, "summer");

            for (const villager of world.villagers) {
                if (villager.working) {
                    worked.add(villager.role);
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
        expect(worked.size).toBeGreaterThanOrEqual(5);
    });
});
