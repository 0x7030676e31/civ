import { describe, expect, test } from "bun:test";
import { INFUSE_COST, WARD_REACH } from "../src/game/flux";
import { burst, calm, fluxRoom, infuse, looseFlux, warded } from "../src/settlement/flux";
import { footprintAt } from "../src/settlement/settlement";
import type { Tile } from "../src/settlement/tiles";
import { World } from "../src/settlement/world";

const DAY = 300;

function pass(world: World, seconds: number, step = 0.2) {
    for (let i = 0; i < seconds / step; i++) {
        world.update(step);
    }
}

function spot(world: World, type: string, from = 4): Tile {
    for (let radius = from; radius < 30; radius++) {
        for (let dy = -radius; dy <= radius; dy++) {
            for (let dx = -radius; dx <= radius; dx++) {
                const tile = { tx: world.site.tx + dx, ty: world.site.ty + dy };

                if (world.settlement.canBuild(footprintAt(type, tile), type)) {
                    return tile;
                }
            }
        }
    }

    throw new Error("no room near the village");
}

function raise(world: World, type: string) {
    return world.settlement.build(type, footprintAt(type, spot(world, type)))!;
}

/** A world in the Hearth age, with nothing eating, spoiling or breaking out of its own accord. */
function hearth() {
    const world = new World("civ");
    const quiet = world as unknown as { eat(): void; spoil(): void; hazards(): void };

    quiet.eat = () => {};

    quiet.spoil = () => {};

    quiet.hazards = () => {};

    world.chaos.update = () => {};

    world.era = 2;
    Object.assign(world.stock, { wood: 600, stone: 600, flux: 0 });

    return world;
}

describe("keeping Flux", () => {
    test("jars keep it quiet, and only what has no room is loose", () => {
        const world = hearth();

        world.stock.flux = 25;
        expect(looseFlux(world)).toBe(25);
        raise(world, "flux-jar");
        raise(world, "flux-jar");
        expect(fluxRoom(world)).toBe(20);
        expect(looseFlux(world)).toBe(5);
    });

    test("a burst vessel spills half of what it held", () => {
        const world = hearth();
        const jar = raise(world, "flux-jar");

        world.stock.flux = 10;
        burst(world, jar);
        expect(world.stock.flux).toBe(5);
    });
});

describe("ward stones", () => {
    test("cost Flux, hold rifts outside their ring and go dark without it", () => {
        const world = hearth();
        const at = spot(world, "ward-stone");

        expect(world.place("ward-stone", footprintAt("ward-stone", at))).toBeNull();
        world.stock.flux = 6;

        const ward = world.place("ward-stone", footprintAt("ward-stone", at))!;

        expect(ward).not.toBeNull();
        expect(world.stock.flux).toBe(1);
        world.workOn(ward, 1000);
        expect(warded(world, at)).toBe(true);
        expect(warded(world, { tx: at.tx + WARD_REACH + 1, ty: at.ty })).toBe(false);

        for (let i = 0; i < 30; i++) {
            const rift = world.chaos.outbreaks.start(world, "leak");

            expect(rift && warded(world, rift)).toBeFalsy();
        }

        world.chaos.outbreaks.list = [];
        pass(world, DAY * 1.2);
        expect(ward.dark).toBe(true);
        expect(warded(world, at)).toBe(false);
    });
});

describe("infusion", () => {
    test("doubles what a building does, stains it until it wakes, and it then recovers", () => {
        const world = hearth();
        const [tent] = world.settlement.finished("hide-tent");
        const beds = world.settlement.bedsIn(tent!);

        world.stock.flux = 200;
        expect(infuse(world, tent!.id)).toBe(true);
        expect(world.stock.flux).toBe(200 - INFUSE_COST);
        expect(world.settlement.bedsIn(tent!)).toBe(beds * 2);

        pass(world, DAY * 9);
        expect(tent!.woken).toBe(true);
        expect(world.settlement.bedsIn(tent!)).toBe(0);

        expect(calm(world, tent!.id)).toBe(true);
        expect(world.settlement.bedsIn(tent!)).toBe(beds);
        expect(tent!.taint).toBeUndefined();
    });

    test("a woken building settles by itself in time", () => {
        const world = hearth();
        const [tent] = world.settlement.finished("hide-tent");

        tent!.woken = true;
        tent!.taint = 1;
        pass(world, DAY * 3);
        expect(tent!.woken).toBeUndefined();
    });

    test("without Flux to feed it, a building is simply let go", () => {
        const world = hearth();
        const [tent] = world.settlement.finished("hide-tent");

        world.stock.flux = INFUSE_COST;
        infuse(world, tent!.id);
        pass(world, 5);
        expect(tent!.infused).toBeUndefined();
        expect(tent!.woken).toBeUndefined();
    });
});

describe("anchored rifts", () => {
    test("stay as they are while paid for and break loose when they are not", () => {
        const world = hearth();
        const at = spot(world, "ward-stone", 10);

        world.stock.flux = 9;

        const rift = world.chaos.outbreaks.start(world, "bloom", at)!;

        expect(world.chaos.outbreaks.anchor(world, rift.id)).toBe(true);
        expect(world.chaos.outbreaks.active).toHaveLength(0);
        // A little over what one day costs.
        pass(world, DAY * 0.5);
        expect(rift.anchored).toBe(true);
        pass(world, DAY);
        expect(rift.anchored).toBeUndefined();
    });

    test("a field in an anchored time pocket races ahead", () => {
        const world = hearth();
        const [near, far] = world.settlement.finished("crop-plot");

        for (const plot of [near!, far!]) {
            plot.crop!.growth = 0;
            plot.crop!.loads = 0;
        }

        world.stock.flux = 100;

        const rift = world.chaos.outbreaks.start(world, "timepocket", { tx: near!.tx - 3, ty: near!.ty })!;

        world.chaos.outbreaks.anchor(world, rift.id);
        // Far enough that the pocket reaches only the one field.
        far!.tx += 60;
        pass(world, 40);
        expect(near!.crop!.growth).toBeGreaterThan(far!.crop!.growth * 2);
    });
});

describe("long walks", () => {
    test("explorers who cannot reach a patch of cloud give it up and go on finding new ground", () => {
        for (const seed of ["moss", "27g0x"]) {
            const world = new World(seed);
            const quiet = world as unknown as { eat(): void; hazards(): void };

            quiet.eat = () => {};

            quiet.hazards = () => {};

            world.chaos.update = () => {};

            world.villagers.forEach((villager, index) => villager.assign(index ? "idle" : "explorer"));
            pass(world, DAY * 3);

            const early = world.fog.size;

            pass(world, DAY * 4);
            expect(world.fog.size).toBeGreaterThan(early + 60);
        }
    });
});
