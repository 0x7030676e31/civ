import { describe, expect, test } from "bun:test";
import { createRng } from "../src/core/rng";
import { DAY_SECONDS } from "../src/atmosphere/sky";
import { cover, dangerOf, meet, roleOf, type Danger, type Member } from "../src/settlement/expedition";
import type { Job } from "../src/game/jobs";
import { World } from "../src/settlement/world";

const member = (id: number, job: Job, guard = false): Member => ({ id, job, guard });
const beasts = (level: number): Danger => ({ threat: "beasts", level, name: "wolves" });

/** How the same meeting goes over many tries. */
function tally(party: Member[], danger: Danger) {
    const rng = createRng(7);
    let hurt = 0;
    let dead = 0;
    let routed = 0;
    const tries = 4000;

    for (let i = 0; i < tries; i++) {
        const result = meet(party, danger, rng);

        hurt += result.struck.length ? 1 : 0;
        dead += result.struck.filter((one) => one.dies).length;
        routed += result.routed ? 1 : 0;
    }

    return { hurt: hurt / tries, dead: dead / tries, routed: routed / tries };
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
    test("a warden in front holds against beasts where three hands do not", () => {
        const hands = [member(1, "woodcutter"), member(2, "builder"), member(3, "farmer")];
        const guarded = [member(1, "warden", true), member(2, "builder"), member(3, "farmer")];

        expect(cover(hands, beasts(1.8))).toBe("open");
        expect(cover(guarded, beasts(1.8))).not.toBe("open");
        expect(tally(guarded, beasts(1.8)).hurt).toBeLessThan(tally(hands, beasts(1.8)).hurt);
    });

    test("a sword does little against chaos, and a Flux-weaver a lot", () => {
        const chaos: Danger = { threat: "chaos", level: 1.8, name: "twisted things" };
        const fighters = [member(1, "warden", true), member(2, "hunter")];
        const warders = [member(1, "flux-weaver", true), member(2, "priest")];

        expect(tally(warders, chaos).hurt).toBeLessThan(tally(fighters, chaos).hurt);
    });

    test("scouts take the edge off", () => {
        const plain = [member(1, "warden", true), member(2, "woodcutter")];
        const scouted = [member(1, "warden", true), member(2, "explorer")];

        expect(tally(scouted, beasts(2.2)).hurt).toBeLessThan(tally(plain, beasts(2.2)).hurt);
    });

    test("the guardian is struck first, and others only when it goes badly", () => {
        const party = [member(1, "builder", true), member(2, "builder"), member(3, "builder")];
        const rng = createRng(3);

        for (let i = 0; i < 300; i++) {
            const result = meet(party, beasts(2.4), rng);

            if (result.struck.length) {
                expect(result.struck[0]!.id).toBe(1);
            }
        }
    });

    test("people usually come home hurt, and deaths are rare", () => {
        const party = [member(1, "builder", true), member(2, "builder"), member(3, "builder")];
        const result = tally(party, beasts(2.4));

        expect(result.hurt).toBeGreaterThan(0.8);
        expect(result.dead).toBeGreaterThan(0);
        expect(result.dead).toBeLessThan(0.2);
    });

    test("an easy trip is not a danger at all", () => {
        const party = [member(1, "warden", true), member(2, "hunter"), member(3, "forager")];

        expect(tally(party, beasts(0.8)).hurt).toBe(0);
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
