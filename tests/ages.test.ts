import { describe, expect, test } from "bun:test";
import { ERAS } from "../src/game/eras";
import { DISCOVERIES } from "../src/game/research";
import { getAnimations } from "../src/render/sprites";
import { doorOf, footprintAt, footprintOf, TURNS } from "../src/settlement/settlement";
import { haulOf } from "../src/settlement/sites";
import type { Tile } from "../src/settlement/tiles";
import { World } from "../src/settlement/world";

const DAY = 300;

function pass(world: World, seconds: number, step = 0.1) {
    for (let i = 0; i < seconds / step; i++) {
        world.update(step);
    }
}

function search(world: World, accept: (tile: Tile) => boolean): Tile {
    for (let radius = 4; radius < 30; radius++) {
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

const stocked = () => {
    const world = new World("civ");

    Object.assign(world.stock, { wood: 600, stone: 600, grain: 3000 });

    return world;
};

describe("research", () => {
    test("costs knowledge, waits for its age and for what comes before it", () => {
        const world = stocked();

        expect(world.research("axes")).toBe(false);
        world.stock.knowledge = 100;
        expect(world.research("axes")).toBe(true);
        expect(world.research("axes")).toBe(false);
        expect(world.research("bins")).toBe(false);
        world.era = 2;
        expect(world.research("bins")).toBe(false);
        expect(world.research("smoking")).toBe(true);

        const [store] = world.settlement.finished("storehouse");
        const places = store!.store!.goods.length;

        expect(world.research("bins")).toBe(true);
        expect(store!.store!.goods.length).toBe(places + 1);
        expect(world.setSlot(store!.id, places, "stone")).toBe(true);
    });

    test("every discovery that follows another follows one from an earlier or the same age", () => {
        for (const entry of DISCOVERIES) {
            if (entry.after) {
                const before = DISCOVERIES.find((other) => other.id === entry.after)!;

                expect(before.era).toBeLessThanOrEqual(entry.era);
            }
        }
    });

    test("with rotation, a field grows two crops by turns", () => {
        const world = stocked();
        const [plot] = world.settlement.finished("crop-plot");

        world.crops.turnip = "known";
        expect(world.sowSecond(plot!.id, "turnip")).toBe(false);
        world.discovered.add("rotation");
        expect(world.sowSecond(plot!.id, "turnip")).toBe(true);
        plot!.crop!.growth = 0.999;
        pass(world, 3);
        expect(plot!.crop!.loads).toBe(5);
    });
});

describe("great works", () => {
    test("are raised in three stages, and only once", () => {
        const world = stocked();
        const spot = search(
            world,
            (at) =>
                world.settlement.canBuild(footprintAt("cairn", at), "cairn") &&
                !world.settlement.obstructions(footprintAt("cairn", at)).length,
        );
        const cairn = world.place("cairn", footprintAt("cairn", spot))!;

        expect(cairn).not.toBeNull();
        expect(world.atLimit("cairn")).toBe(true);

        for (let stage = 1; stage <= 3; stage++) {
            world.workOn(cairn, 1000);
            expect(cairn.stage).toBe(stage);
            expect(!!cairn.site).toBe(stage < 3);
        }

        expect(world.settlement.finished("cairn").length).toBe(1);
        expect(ERAS[1]!.needs!.monument).toBe("cairn");
    });
});

describe("turned buildings", () => {
    test("swap their ground about and put the doorstep on the side they face", () => {
        expect(footprintOf("hide-tent", "w")).toEqual([3, 2]);
        expect(footprintOf("temple", "w")).toEqual([3, 3]);
        expect(footprintOf("campfire", "w")).toEqual([3, 2]);
        expect(footprintOf("totem", "w")).toEqual([1, 2]);
        expect(footprintOf("lantern", "w")).toEqual([1, 1]);

        for (const facing of TURNS) {
            const world = stocked();
            const spot = search(world, (at) =>
                world.settlement.canBuild(footprintAt("hide-tent", at, facing), "hide-tent"),
            );
            const tent = world.settlement.build(
                "hide-tent",
                footprintAt("hide-tent", spot, facing),
                undefined,
                facing,
            )!;
            const door = doorOf(tent);
            const outside = {
                s: door.ty === tent.ty + tent.height,
                n: door.ty === tent.ty - 1,
                w: door.tx === tent.tx - 1,
                e: door.tx === tent.tx + tent.width,
            }[facing];

            expect(outside).toBe(true);
            expect(world.settlement.entrancesOnto(door.tx, door.ty)).toContain(tent);
            expect(new World(world.seed, world.save()).settlement.buildings.get(tent.id)!.facing).toBe(
                tent.facing,
            );
        }
    });

    test("everything that stands on the grid can be drawn from every side", () => {
        for (const type of [
            "storehouse",
            "hide-tent",
            "round-hut",
            "cottage",
            "smithy",
            "temple",
            "shrine",
            "windmill",
            "workshop",
            "granary",
            "flux-altar",
            "campfire",
            "totem",
            "well",
            "woodpile",
            "market-stall",
            "signpost",
            "lantern",
            "crop-plot",
            "cairn",
            "great-hall",
        ]) {
            for (const facing of ["n", "w", "e"]) {
                expect(getAnimations(type, facing).idle!.length).toBeGreaterThan(0);
            }
        }
    });
});

describe("the unknown", () => {
    test("most of the world lies under cloud, and explorers lift it", () => {
        const world = stocked();

        expect(world.fog.knows(world.site.tx, world.site.ty)).toBe(true);
        expect(world.fog.knows(world.site.tx + 120, world.site.ty)).toBe(false);

        const before = world.fog.size;

        world.villagers[0]!.assign("explorer");
        pass(world, DAY * 0.6, 0.1);
        expect(world.fog.size).toBeGreaterThan(before + 8);
        expect(new World(world.seed, world.save()).fog.size).toBe(world.fog.size);
    });

    test("every world has artifacts enough to be found for the ages that ask for them", () => {
        for (const seed of ["civ", "ember", "27g0x"]) {
            const world = new World(seed);
            const artifacts = world.sites.reduce((sum, place) => sum + haulOf(seed, place).artifacts, 0);

            expect(artifacts).toBeGreaterThanOrEqual(ERAS[2]!.needs!.artifacts);
        }
    });

    test("an expedition goes to a sighted place and brings back what is there", () => {
        const world = stocked();
        const place = world.sites.find((entry) => entry.kind === "ruin")!;

        const two = () => world.travellers.slice(0, 2).map((villager) => villager.id);

        expect(world.expedition(place.id, two(), null)).toBe(false);
        world.fog.reveal(place.tx, place.ty, 12);
        expect(world.expedition(place.id, two(), null)).toBe(true);
        expect(world.partyAt(place.id).length).toBe(2);
        pass(world, DAY * 1.5, 0.2);
        expect(world.looted.has(place.id)).toBe(true);
        expect(world.artifacts).toBe(1);
        expect(world.partyAt(place.id).length).toBe(0);
        expect(world.expedition(place.id, two(), null)).toBe(false);
    });
});

describe("what an age asks for", () => {
    test("firewood in any winter, and variety and faith from the third age", () => {
        const world = stocked();

        expect(world.demands()).toEqual([]);
        world.era = 3;
        world.forcedSeason = "winter";
        world.stock.wood = 0;

        const unmet = world.demands().filter((demand) => !demand.met);

        expect(unmet.length).toBe(3);
    });
});
