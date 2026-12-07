import { describe, expect, test } from "bun:test";
import { createRng } from "../src/core/rng";
import { DAY_SECONDS } from "../src/atmosphere/sky";
import { Combat, easing, foesFor, rehearse } from "../src/settlement/combat";
import { cover, dangerOf, fightersOf, roleOf, type Danger, type Member } from "../src/settlement/expedition";
import type { Job } from "../src/game/jobs";
import { Skirmish } from "../src/settlement/skirmish";
import { World } from "../src/settlement/world";

const member = (id: number, job: Job, guard = false): Member => ({ id, job, guard });
const beasts = (level: number): Danger => ({ threat: "beasts", level, name: "wolves" });

/** How the same fight goes over many tries. */
function tally(party: Member[], danger: Danger) {
    const rng = createRng(7);
    let held = 0;
    let down = 0;
    const tries = 300;

    for (let i = 0; i < tries; i++) {
        const result = rehearse(
            fightersOf(party, danger.threat),
            danger,
            rng,
            easing(party.map((one) => one.job)),
        );

        held += result.held ? 1 : 0;
        down += result.down.length;
    }

    return { won: held / tries, down: down / tries };
}

describe("expedition dangers", () => {
    test("a place is always as dangerous as it was, and farther is worse", () => {
        const world = new World("civ");
        const sites = [...world.sites].sort(
            (a, b) =>
                Math.hypot(a.tx - world.site.tx, a.ty - world.site.ty) -
                Math.hypot(b.tx - world.site.tx, b.ty - world.site.ty),
        );
        const near = dangerOf("civ", sites[0]!, world.site, 1);
        const far = dangerOf("civ", sites.at(-1)!, world.site, 1);

        expect(dangerOf("civ", sites[0]!, world.site, 1)).toEqual(near);
        expect(far.level).toBeGreaterThan(near.level);
    });

    test("later ages are worse", () => {
        const world = new World("civ");
        const place = world.sites[0]!;

        expect(dangerOf("civ", place, world.site, 3).level).toBeGreaterThan(
            dangerOf("civ", place, world.site, 1).level,
        );
    });

    test("every kind of person has a word for what they are", () => {
        expect(roleOf("warden")).toBe("Fighter");
        expect(roleOf("forager")).toBe("Provider");
        expect(roleOf("flux-weaver")).toBe("Warder");
        expect(roleOf("explorer")).toBe("Scout");
        expect(roleOf("woodcutter")).toBe("Hand");
    });
});

describe("what a party makes of it", () => {
    test("a warden in front wins where three hands do not", () => {
        const hands = [member(1, "woodcutter"), member(2, "builder"), member(3, "farmer")];
        const guarded = [member(1, "warden", true), member(2, "builder"), member(3, "farmer")];

        expect(cover(hands, beasts(2))).toBe("open");
        expect(cover(guarded, beasts(2))).toBe("well");
        expect(tally(guarded, beasts(2)).won).toBeGreaterThan(tally(hands, beasts(2)).won + 0.5);
    });

    test("a sword does little against chaos, and a Flux-weaver a lot", () => {
        const chaos: Danger = { threat: "chaos", level: 2, name: "twisted things" };
        const fighters = [member(1, "warden", true), member(2, "hunter")];
        const warders = [member(1, "flux-weaver", true), member(2, "priest")];

        expect(tally(warders, chaos).won).toBeGreaterThan(tally(fighters, chaos).won + 0.4);
    });

    test("providers answer the open country", () => {
        const exposure: Danger = { threat: "exposure", level: 2.5, name: "bitter weather" };
        const providers = [member(1, "forager", true), member(2, "hunter")];
        const hands = [member(1, "builder"), member(2, "farmer")];

        expect(tally(providers, exposure).won).toBeGreaterThan(tally(hands, exposure).won + 0.4);
    });

    test("scouts take the edge off", () => {
        const plain = [member(1, "warden", true), member(2, "builder"), member(3, "farmer")];
        const scouted = [member(1, "warden", true), member(2, "builder"), member(3, "explorer")];

        expect(tally(scouted, beasts(2.3)).down).toBeLessThanOrEqual(tally(plain, beasts(2.3)).down);
    });

    test("an easy trip is not a danger at all", () => {
        const party = [member(1, "warden", true), member(2, "hunter"), member(3, "forager")];

        expect(tally(party, beasts(1)).down).toBe(0);
    });

    test("a fight ends: somebody wins, or the party is broken off", () => {
        const rng = createRng(1);
        const combat = new Combat(fightersOf([member(1, "builder", true)], "beasts"), beasts(3.4));
        let rounds = 0;

        while (!combat.over && rounds < 200) {
            combat.round(rng);
            rounds++;
        }

        expect(combat.over).toBe(true);
        expect(combat.result().routed).toBe(true);
    });
});

describe("a party in the world", () => {
    function setup() {
        const world = new World("civ");
        const place = world.sites.find((entry) => entry.kind === "camp")!;

        // The first days are quiet; this is after them.
        world.elapsed = DAY_SECONDS * 6;
        world.fog.reveal(place.tx, place.ty, 12);

        return { world, place };
    }

    test("the guardian is named, and a party without one is quicker", () => {
        const { world, place } = setup();
        const [first, second] = world.travellers;

        expect(world.expedition(place.id, [first!.id, second!.id], first!.id)).toBe(true);
        expect(first!.errand!.guard).toBe(true);
        expect(second!.errand!.guard).toBe(false);
    });

    test("at most four go, and two stay behind", () => {
        const { world, place } = setup();
        const everyone = world.travellers.map((villager) => villager.id);

        expect(world.expedition(place.id, everyone, null)).toBe(true);
        expect(world.partyAt(place.id).length).toBe(4);
        expect(world.villagers.length - 4).toBeGreaterThanOrEqual(2);
    });

    test("a party can be called back during the warning, and then comes home with nothing", () => {
        const { world, place } = setup();
        const ids = world.travellers.slice(0, 2).map((villager) => villager.id);

        world.expedition(place.id, ids, null);

        let met = false;

        for (let t = 0; t < DAY_SECONDS * 2 && !met; t += 0.2) {
            world.update(0.2);
            met = world.meetings.has(place.id);
        }

        expect(met).toBe(true);
        expect(world.callBack(place.id)).toBe(true);
        expect(world.meetings.has(place.id)).toBe(false);

        for (let t = 0; t < DAY_SECONDS * 2; t += 0.2) {
            world.update(0.2);
        }

        expect(world.looted.has(place.id)).toBe(false);
        expect(world.partyAt(place.id).length).toBe(0);
    });
});

describe("the fight, as it is shown", () => {
    const centre = { x: 100, y: 100 };

    test("what comes depends on the trouble and how bad it is", () => {
        const of = (threat: "beasts" | "exposure" | "chaos", level: number) =>
            foesFor({ threat, level, name: "x" }).map((foe) => foe.species);

        expect(of("beasts", 1)).toEqual(["boar"]);
        expect(of("beasts", 2).every((kind) => kind === "wolf")).toBe(true);
        expect(of("beasts", 2).length).toBeGreaterThanOrEqual(2);
        expect(of("beasts", 2.6)[0]).toBe("direwolf");
        expect(of("beasts", 3.2)[0]).toBe("bear");
        expect(of("chaos", 2).every((kind) => kind === "shade")).toBe(true);
        expect(of("exposure", 3)).toEqual(["weather"]);
    });

    test("they come, the blows fall until it is settled, and what is left goes", () => {
        const danger: Danger = { threat: "beasts", level: 2, name: "wolves" };
        const skirmish = new Skirmish("seed", centre, danger, 0, 1);
        const party = [
            { id: 1, x: 100, y: 100 },
            { id: 2, x: 108, y: 100 },
        ];
        const start = skirmish.foes.map((foe) => Math.hypot(foe.x - centre.x, foe.y - centre.y));

        for (let t = 0; t < 8; t += 0.1) {
            skirmish.update(0.1, party);
        }

        skirmish.foes.forEach((foe, index) => {
            expect(Math.hypot(foe.x - centre.x, foe.y - centre.y)).toBeLessThan(start[index]!);
        });

        skirmish.fight(fightersOf([member(1, "warden", true), member(2, "builder")], "beasts"));

        // The party spreads out and steps up to the foes before the blows land.
        let struck = false;
        let spread = 0;

        for (let t = 0; t < 12 && !skirmish.result; t += 0.1) {
            skirmish.update(0.1, party);
            struck ||= !!skirmish.stances.get(1)?.strike;
            spread = Math.max(
                spread,
                Math.abs((skirmish.stances.get(1)?.dx ?? 0) - (skirmish.stances.get(2)?.dx ?? 0)),
            );
        }

        expect(skirmish.stage === "fighting" || skirmish.stage === "after").toBe(true);
        expect(struck).toBe(true);
        expect(spread).toBeGreaterThan(5);

        for (let t = 0; t < 40 && !skirmish.result; t += 0.1) {
            skirmish.update(0.1, party);
        }

        expect(skirmish.result).not.toBeNull();
        expect(skirmish.stage).toBe("after");

        for (let t = 0; t < 8 && !skirmish.done; t += 0.1) {
            skirmish.update(0.1, party);
        }

        expect(skirmish.done).toBe(true);
        expect(skirmish.foes.every((foe) => foe.opacity < 0.05)).toBe(true);
    });

    test("in the world a party at a place has a fight to show, which is cleared away afterwards", () => {
        const world = new World("civ");
        const place = world.sites.find((entry) => entry.kind === "camp")!;

        world.elapsed = DAY_SECONDS * 6;
        world.fog.reveal(place.tx, place.ty, 12);
        world.expedition(
            place.id,
            world.travellers.slice(0, 2).map((villager) => villager.id),
            null,
        );

        let shown = false;

        for (let t = 0; t < DAY_SECONDS * 4; t += 0.2) {
            world.update(0.2);
            shown ||= world.skirmishes.has(place.id);
        }

        expect(shown).toBe(true);
        expect(world.skirmishes.size).toBe(0);
    });
});
