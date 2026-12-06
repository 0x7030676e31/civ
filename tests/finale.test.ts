import { describe, expect, test } from "bun:test";
import { DAY_SECONDS } from "../src/atmosphere/sky";
import { climeOf, DEEDS, menaceOf } from "../src/chaos/finale";
import { CALL_FROM, SHIELD, STAGES } from "../src/balance/finale";
import { GRACE_DAYS } from "../src/balance/village";
import { repair } from "../src/settlement/daily";
import { World } from "../src/settlement/world";
import { loadWorld } from "../src/settlement/current";

const run = (world: World, seconds: number) => {
    for (let passed = 0; passed < seconds && !world.finale.over; passed += 0.25) {
        world.update(0.25);
    }
};

/** A world past its grace, with the clock nearly full. */
function late(clock = 99.9): World {
    const world = new World("civ");

    world.elapsed = GRACE_DAYS * DAY_SECONDS + 1;
    world.chaos.clock = clock;

    return world;
}

/** Puts a world at the head of one of the stages. */
function at(stage: string): World {
    const world = late(100);

    world.update(0.1);
    world.finale.data.stage = STAGES.findIndex(({ id }) => id === stage);
    world.finale.data.spent = 0;

    return world;
}

describe("the beginning of the end", () => {
    test("a full clock brings a day of omens", () => {
        const world = late();

        run(world, 30);

        expect(world.finale.stage?.id).toBe("omens");
        expect(world.finale.data.muster).toBe(world.villagers.length);
    });

    test("it can be called down early, but not too early", () => {
        expect(late(CALL_FROM - 1).finale.call(late(CALL_FROM - 1))).toBe(false);

        const world = late(70);

        expect(world.finale.call(world)).toBe(true);
        expect(world.finale.data.called).toBe(70);
        expect(world.chaos.clock).toBe(100);
        expect(world.finale.call(world)).toBe(false);
    });

    test("the stages follow one another and are saved", () => {
        const world = late();

        run(world, DAY_SECONDS + 20);

        expect(world.finale.trial).toBe("turning");

        const again = loadWorld(world.save());

        expect(again.finale.trial).toBe("turning");
        expect(again.finale.data.spent).toBeCloseTo(world.finale.data.spent, 1);
    });
});

describe("the trials", () => {
    test("the Turning suits the land", () => {
        expect(climeOf("tundra")).toBe("winter");
        expect(climeOf("desert")).toBe("drought");
        expect(climeOf("swamp")).toBe("deluge");
    });

    test("an unfed hearth fails in the Turning, and a fed one holds", () => {
        const bare = at("turning");
        const fed = at("turning");

        bare.stock.wood = 0;
        fed.stock.wood = 2000;

        for (let i = 0; i < 100; i++) {
            bare.finale.update(bare, 0.5);
            fed.finale.update(fed, 0.5);
        }

        expect(bare.finale.data.hearth).toBeLessThan(95);
        expect(fed.finale.data.hearth).toBe(100);
        expect(fed.stock.wood).toBeLessThan(2000);
    });

    test("unrest can be talked down", () => {
        const world = at("fracture");

        world.finale.data.unrest = 70;
        world.stock.grain = 200;

        expect(world.finale.perform(world, "share")).toBe(true);
        expect(world.finale.data.unrest).toBeLessThan(70);
        expect(world.finale.perform(world, "share")).toBe(false);
        expect(world.finale.perform(world, DEEDS.find((deed) => deed.trial === "unmaking")!.id)).toBe(false);
    });

    test("rifts left alone about the hearth drink it dry", () => {
        const world = at("unmaking");

        run(world, DAY_SECONDS * world.finale.stage!.days + 5);

        expect(world.finale.data.outcome?.ending).toBe("ashes");
    });
});

describe("endings", () => {
    test("coming through the last trial scores the run and stops it", () => {
        const world = at("unmaking");

        world.finale.data.spent = DAY_SECONDS * world.finale.stage!.days - 0.1;
        world.finale.update(world, 0.2);

        const outcome = world.finale.data.outcome!;

        expect(outcome.ending).not.toBe("ashes");
        expect(outcome.total).toBe(outcome.lines.reduce((sum, line) => sum + line.points, 0));
        expect(world.chaos.outbreaks.list).toHaveLength(0);

        const when = world.elapsed;

        world.update(1);

        expect(world.elapsed).toBe(when);
        expect(loadWorld(world.save()).finale.data.outcome?.total).toBe(outcome.total);
    });

    test("too few people is the end at any time after the grace", () => {
        const world = new World("civ");

        world.elapsed = GRACE_DAYS * DAY_SECONDS + 1;
        world.villagers = world.villagers.slice(0, 2);
        world.update(0.1);

        expect(world.finale.data.outcome?.ending).toBe("ashes");
    });

    test("the hearth cannot be taken down", () => {
        const world = new World("civ");
        const hearth = world.finale.hearthOf(world)!;

        expect(world.demolish(hearth.tx, hearth.ty)).toBe(false);
        expect(world.finale.hearthOf(world)).toBe(hearth);
    });
});

describe("hardship", () => {
    test("each finale deed can be done only once", () => {
        const world = at("fracture");

        world.stock.grain = 2000;

        expect(world.finale.perform(world, "share")).toBe(true);
        world.elapsed += DAY_SECONDS;
        expect(world.finale.perform(world, "share")).toBe(false);
    });

    test("a wilder village meets a harsher end", () => {
        expect(menaceOf(95)).toBeGreaterThan(menaceOf(40));
    });

    test("buying rifts off grows dearer each time", () => {
        const world = new World("civ");
        const first = world.chaos.outbreaks.start(world, "leak")!;
        const second = world.chaos.outbreaks.start(world, "leak", { tx: first.tx + 3, ty: first.ty })!;

        world.stock.stone = 500;

        const before = world.chaos.outbreaks.priceOf(world, second).stone;

        world.chaos.outbreaks.pay(world, first.id);

        expect(world.chaos.outbreaks.priceOf(world, second).stone).toBeGreaterThan(before);
    });

    test("repairs nobody can pay for put buildings out of use", () => {
        const world = new World("civ");

        world.elapsed = DAY_SECONDS * 6;
        world.stock.wood = 0;
        repair(world);

        expect([...world.settlement.buildings.values()].some((entry) => entry.stilled?.by === "wear")).toBe(
            true,
        );
    });

    test("surges are told of before they break", () => {
        const world = late(0);

        run(world, DAY_SECONDS * 1.3);

        expect(world.chaos.surgeIn).not.toBeNull();
    });
});

describe("the Flux shield", () => {
    test("blunts harm for a while, twice a trial, dearer the second time", () => {
        const world = at("fracture");
        const deed = DEEDS.find((entry) => entry.id === "shield")!;

        world.stock.flux = 100;

        expect(world.finale.priceOf(world, deed).flux).toBe(SHIELD.costs[0]);
        expect(world.finale.perform(world, "shield")).toBe(true);
        expect(world.finale.priceOf(world, deed).flux).toBe(SHIELD.costs[1]);

        const before = world.finale.data.hearth;

        world.finale.strike(10);

        expect(before - world.finale.data.hearth).toBeLessThan(
            10 * world.finale.data.menace * SHIELD.harm + 0.001,
        );
        expect(world.finale.perform(world, "shield")).toBe(true);
        expect(world.finale.perform(world, "shield")).toBe(false);
    });

    test("never skips a trial: the clock does not move for Flux", () => {
        const world = at("turning");

        world.stock.flux = 500;
        world.finale.perform(world, "shield");

        expect(world.finale.trial).toBe("turning");
        expect(world.chaos.clock).toBeGreaterThanOrEqual(100);
    });
});
