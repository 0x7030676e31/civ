import { OUTBREAKS } from "../src/chaos/outbreaks";
import { HEALING_DAYS } from "../src/balance/hardship";
import { describe, expect, test } from "bun:test";
import { Sky } from "../src/atmosphere/sky";
import { bandAt } from "../src/chaos/bands";
import { pressureOn } from "../src/chaos/pressure";
import { footprintAt } from "../src/settlement/settlement";
import { World } from "../src/settlement/world";

const DAY = 300;

function pass(world: World, seconds: number, step = 0.1) {
    for (let i = 0; i < seconds / step; i++) {
        world.update(step);
    }
}

/** A finished building somewhere free near the camp. */
function raise(world: World, type: string) {
    for (let radius = 3; radius < 40; radius++) {
        for (let dx = -radius; dx <= radius; dx++) {
            const area = footprintAt(type, { tx: world.site.tx + dx, ty: world.site.ty - radius });
            const building = world.settlement.build(type, area);

            if (building) {
                return building;
            }
        }
    }

    throw new Error(`no room for a ${type}`);
}

describe("the chaos meter", () => {
    test("a new camp starts in Flow", () => {
        const world = new World("civ");

        expect(world.chaos.band.id).toBe("flow");
        expect(bandAt(10).id).toBe("stagnation");
        expect(bandAt(70).id).toBe("turmoil");
        expect(bandAt(99).id).toBe("collapse");
    });

    test("growth pushes it up and calming buildings pull it down", () => {
        const world = new World("civ");
        const before = pressureOn(world).target;

        for (let i = 0; i < 4; i++) {
            raise(world, "hide-tent");
        }

        const grown = pressureOn(world).target;

        raise(world, "shrine");
        raise(world, "shrine");

        expect(grown).toBeGreaterThan(before);
        expect(pressureOn(world).target).toBeLessThan(grown);
    });

    test("Flow teaches, stagnation does not", () => {
        const world = new World("civ");

        pass(world, 30);
        expect(world.stock.knowledge).toBeGreaterThan(0);
        expect(bandAt(5).insight).toBe(0);
    });
});

describe("events", () => {
    test("nothing happens during the grace period, however wild things are", () => {
        const world = new World("civ");

        for (let i = 0; i < 40; i++) {
            world.chaos.stir(100);
            pass(world, 20, 0.5);
        }

        expect(world.chaos.outbreaks.list.length).toBe(0);
        expect(world.chaos.burning.length).toBe(0);
        expect(world.villagers.length).toBe(8);
    });

    test("an untended fire takes the building; wardens put it out", () => {
        const left = new World("civ");
        const doomed = raise(left, "cottage");

        for (const villager of left.villagers) {
            villager.assign("forager");
        }

        left.sky.weatherMode = "clear";
        left.chaos.ignite(left, doomed);
        pass(left, 150);
        expect(left.settlement.buildings.has(doomed.id)).toBe(false);

        const tended = new World("civ");
        const saved = raise(tended, "cottage");

        for (const villager of tended.villagers) {
            villager.assign("warden");
        }

        tended.sky.weatherMode = "clear";
        tended.chaos.ignite(tended, saved);
        pass(tended, 90);
        expect(saved.fire).toBeUndefined();
        expect(tended.settlement.buildings.has(saved.id)).toBe(true);
    });

    test("a second injury before healing is fatal", () => {
        const world = new World("civ");
        const victim = world.villagers[0]!;

        world.injure(victim, "fell");
        expect(victim.hurt).toBeGreaterThan(0);
        expect(world.villagers.length).toBe(8);
        world.injure(victim, "fell again");
        expect(world.villagers.length).toBe(7);
    });

    test("injuries heal with rest", () => {
        const world = new World("civ");

        world.injure(world.villagers[0]!, "fell");
        pass(world, DAY * HEALING_DAYS + 5, 0.5);
        expect(world.villagers[0]!.hurt).toBe(0);
    });

    test("chaos survives saving and loading", () => {
        const world = new World("civ");

        world.chaos.stir(20);
        world.chaos.outbreaks.start(world, "leak");
        pass(world, 5);

        const data = JSON.parse(JSON.stringify(world.save()));
        const loaded = new World(data.seed, data);

        expect(loaded.chaos.level).toBeCloseTo(world.chaos.level, 6);
        expect(loaded.chaos.clock).toBeCloseTo(world.chaos.clock, 6);
        expect(loaded.chaos.outbreaks.list).toEqual(world.chaos.outbreaks.list);
    });
});

describe("outbreaks", () => {
    test("grow while ignored, and the game never stops for them", () => {
        const world = new World("civ");
        const leak = world.chaos.outbreaks.start(world, "leak")!;
        const before = world.elapsed;

        pass(world, 60);
        expect(world.elapsed).toBeGreaterThan(before);
        expect(leak.strength).toBeGreaterThan(0.3);
    });

    test("people sent to one contain it and bring something back", () => {
        const world = new World("civ");
        const leak = world.chaos.outbreaks.start(world, "leak", {
            tx: world.site.tx,
            ty: world.site.ty + 6,
        })!;

        world.villagers[0]!.assign("warden");
        world.villagers[1]!.assign("warden");
        expect(world.dispatch(leak.id)).toBe(true);
        expect(world.dispatch(leak.id)).toBe(true);
        pass(world, 150);
        expect(world.chaos.outbreaks.find(leak.id)).toBeUndefined();
        expect(world.stock.flux).toBeGreaterThanOrEqual(OUTBREAKS.leak.reward.flux!);
        expect(world.villagers.every((villager) => villager.mission === null)).toBe(true);
    });

    test("one left to ripen pays more than one closed at once", () => {
        const make = (strength: number) => {
            const world = new World("civ");
            const leak = world.chaos.outbreaks.start(world, "leak", {
                tx: world.site.tx,
                ty: world.site.ty + 6,
            })!;

            leak.strength = strength;
            world.stock.flux = 0;
            leak.contained = 1000;
            world.chaos.outbreaks.update(world, 0.5);

            return world.stock.flux;
        };

        expect(make(0.9)).toBeGreaterThan(make(0.3));
    });

    test("those without the knack cannot be sent", () => {
        const world = new World("civ");
        const leak = world.chaos.outbreaks.start(world, "leak")!;

        expect(world.dispatch(leak.id)).toBe(false);
    });

    test("paying ends one at once, but only with the means", () => {
        const world = new World("civ");
        const leak = world.chaos.outbreaks.start(world, "leak")!;

        world.stock.stone = 0;
        expect(world.chaos.outbreaks.pay(world, leak.id)).toBe(false);
        world.stock.stone = 20;
        expect(world.chaos.outbreaks.pay(world, leak.id)).toBe(true);
        expect(world.stock.stone).toBe(5);
        expect(world.chaos.outbreaks.stains.length).toBe(1);
    });
});

describe("the wild", () => {
    test("animals live far from the village too", () => {
        const world = new World("civ");

        world.focus = { tx: world.site.tx + 200, ty: world.site.ty + 40 };
        pass(world, 20);

        const far = world.creatures.filter(
            (creature) => Math.abs(creature.walker.tile.tx - world.focus.tx) < 45,
        );

        expect(far.length).toBeGreaterThan(0);
    });

    test("an animal turns without a word being said, and the first by the fourth day", () => {
        const world = new World("civ");

        Object.assign(world.stock, { grain: 4000 });
        pass(world, DAY * 3.3, 0.5);
        expect(world.wildlife.beasts.length).toBeGreaterThan(0);

        const species = world.wildlife.beasts[0]!.species;

        expect(world.messages.some((message) => message.text.includes(species))).toBe(false);
        expect(world.wildlife.beasts[0]!.resting).toBe(false);

        const data = JSON.parse(JSON.stringify(world.save()));

        expect(new World(data.seed, data).wildlife.beasts.length).toBe(world.wildlife.beasts.length);
    });

    test("deer sleep through the night while wolves sleep through the day", () => {
        const world = new World("civ");
        const around = (night: boolean) => ({
            settlement: world.settlement,
            conditions: { ...world.conditions, night, twilight: false, storm: false },
            hour: night ? 1 : 13,
            people: [],
            beasts: [],
            camp: world.site,
        });

        const sleeper = (species: string, night: boolean) => {
            const creature = world.wildlife.summon(species, { tx: world.site.tx + 20, ty: world.site.ty });

            creature.marked = false;
            creature.update(around(night), 0.1);

            return creature.resting;
        };

        expect(sleeper("deer", true)).toBe(true);
        expect(sleeper("deer", false)).toBe(false);
        expect(sleeper("wolf", false)).toBe(true);
        expect(sleeper("wolf", true)).toBe(false);
    });

    test("wild weather only comes with high chaos", () => {
        const strange = (chaos: number) => {
            const sky = new Sky(7);
            const seen = new Set<string>();

            for (let i = 0; i < 400; i++) {
                sky.update(40, "spring", chaos);
                seen.add(sky.kind);
            }

            return ["violet-storm", "ashfall", "flux-mist"].some((kind) => seen.has(kind));
        };

        expect(strange(20)).toBe(false);
        expect(strange(90)).toBe(true);
    });
});
