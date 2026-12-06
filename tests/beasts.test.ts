import { describe, expect, test } from "bun:test";
import { OUTBREAKS } from "../src/chaos/outbreaks";
import { pressureOn } from "../src/chaos/pressure";
import { BREED_IDS, BREEDS } from "../src/game/greatBeasts";
import { getAnimations } from "../src/render/sprites";
import { boostOf } from "../src/settlement/settlement";
import { World } from "../src/settlement/world";
import { loadWorld } from "../src/settlement/current";

const DAY = 300;

function pass(world: World, seconds: number, step = 0.2) {
    for (let i = 0; i < seconds / step; i++) {
        world.update(step);
    }
}

/** A world past its grace, with nothing eating, spoiling or breaking out of its own accord. */
function settled() {
    const world = new World("civ");
    const quiet = world as unknown as { eat(): void; spoil(): void; hazards(): void };

    quiet.eat = () => {};

    quiet.spoil = () => {};

    quiet.hazards = () => {};

    world.chaos.update = () => {};

    world.elapsed = DAY * 6;
    world.beasts.due = Infinity;
    world.beasts.seen = true;
    Object.assign(world.stock, { wood: 100, stone: 100, flux: 20 });

    return world;
}

const camp = (world: World) => ({ tx: world.site.tx + 6, ty: world.site.ty + 6 });

describe("the great beasts", () => {
    test("each has a picture of its own for everything it can be seen doing", () => {
        for (const breed of BREED_IDS) {
            const frames = getAnimations(BREEDS[breed].species, breed);

            for (const name of ["walk", "idle", "sleep", "dead", "bones"]) {
                expect(frames[name]!.length).toBeGreaterThan(0);
            }
        }
    });

    test("arrive unannounced, and are remembered", () => {
        const world = settled();
        const before = world.messages.length;
        const beast = world.beasts.arrive(world, "mossback")!;

        expect(beast.breed).toBe("mossback");
        expect(beast.spared).toBe(true);
        expect(world.messages.length).toBe(before);
        world.spare(beast.id, false);

        const again = loadWorld(JSON.parse(JSON.stringify(world.save())));

        expect(again.wildlife.beasts.map(({ breed, spared }) => [breed, spared])).toEqual([
            ["mossback", false],
        ]);
    });

    test("leave in the end if nobody goes after them", () => {
        const world = settled();

        const beast = world.beasts.arrive(world, "lanternfruit")!;

        pass(world, DAY * 4.5, 0.5);
        expect(world.wildlife.beasts).not.toContain(beast);
    });

    test("the mossback overgrows what it brushes, for a while", () => {
        const world = settled();
        const tent = world.settlement.finished("hide-tent")[0]!;

        world.beasts.arrive(world, "mossback", { tx: tent.tx - 1, ty: tent.ty });
        world.beasts.update(world, 0.2);

        const stilled = [...world.settlement.buildings.values()].filter((building) => building.stilled);

        expect(stilled).toHaveLength(1);
        expect(boostOf(stilled[0]!)).toBe(0);
        world.wildlife.remove(world.wildlife.beasts[0]!, Infinity);
        world.elapsed += DAY;
        world.beasts.update(world, 0.2);
        expect(stilled[0]!.stilled).toBeUndefined();
    });

    test("what they leave can be gathered", () => {
        const world = settled();
        const flux = world.stock.flux;

        world.beasts.sprout(world, "fruit", camp(world));
        world.beasts.gather(world, world.beasts.growths[0]!);
        expect(world.stock.flux).toBe(flux + 1);
        expect(world.beasts.growths).toHaveLength(0);
    });

    test("the old oak steadies the village until it is brought down", () => {
        const world = settled();
        const calm = pressureOn(world).target;
        const oak = world.beasts.arrive(world, "oldoak", camp(world))!;

        expect(pressureOn(world).target).toBeLessThan(calm);
        world.wildlife.remove(oak, Infinity);
        expect(pressureOn(world).target).toBeCloseTo(calm);
    });

    test("the wisp stag leads somebody off until day breaks", () => {
        const world = settled();

        world.sky.hour = 23;
        pass(world, 0.4);

        const walker = world.villagers[0]!;

        walker.indoors = null;
        world.beasts.arrive(world, "wisp", walker.walker.tile);
        world.beasts.update(world, 0.2);

        const led = world.villagers.filter((villager) => villager.lured !== null);

        expect(led).toHaveLength(1);
        world.wildlife.remove(world.wildlife.beasts[0]!, Infinity);
        world.beasts.update(world, 0.2);
        expect(led[0]!.lured).toBeNull();
    });
});

describe("the later rifts", () => {
    test("a hollow takes from the stores, and anchored gives stone", () => {
        const world = settled();
        const hollow = world.chaos.outbreaks.start(world, "hollow")!;
        const stored = () => world.stock.wood + world.stock.stone;
        const before = stored();

        for (let i = 0; i < 400; i++) {
            world.chaos.outbreaks.update(world, 0.5);
        }

        expect(stored()).toBeLessThan(before);
        world.stock.stone = 0;
        expect(world.chaos.outbreaks.anchor(world, hollow.id)).toBe(true);

        for (let i = 0; i < 400; i++) {
            world.chaos.outbreaks.update(world, 0.5);
        }

        expect(world.stock.stone).toBeGreaterThan(0);
    });

    test("an anchored echo gives knowledge", () => {
        const world = settled();
        const echo = world.chaos.outbreaks.start(world, "echo")!;

        world.chaos.outbreaks.anchor(world, echo.id);

        const before = world.stock.knowledge;

        for (let i = 0; i < 600; i++) {
            world.chaos.outbreaks.update(world, 0.5);
        }

        expect(world.stock.knowledge).toBeGreaterThan(before);
    });

    test("a silence stills what stands in it, and anchored holds chaos down", () => {
        const world = settled();
        const tent = world.settlement.finished("hide-tent")[0]!;
        const silence = world.chaos.outbreaks.start(world, "silence", { tx: tent.tx, ty: tent.ty })!;

        world.chaos.outbreaks.update(world, 0.2);
        expect(tent.stilled?.by).toBe("silence");

        const loud = pressureOn(world).target;

        world.chaos.outbreaks.anchor(world, silence.id);
        expect(pressureOn(world).target).toBeLessThan(loud);
    });

    test("every rift can be paid off", () => {
        for (const kind of ["hollow", "echo", "silence"] as const) {
            const world = settled();
            const rift = world.chaos.outbreaks.start(world, kind)!;

            expect(OUTBREAKS[kind].anchor).toBeDefined();
            expect(world.chaos.outbreaks.pay(world, rift.id)).toBe(true);
        }
    });
});
