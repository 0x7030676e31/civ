import { DAY_SECONDS } from "../atmosphere/sky";
import { flammable } from "../chaos/events";
import { spotNear, whereabouts } from "../chaos/outbreaks";
import { inGrace } from "../game/calendar";
import { BREED_IDS, BREEDS, type BreedId, type Growth, type GrowthKind } from "../game/greatBeasts";
import { SCENERY } from "../game/resources";
import { gapBetween } from "../game/reach";
import { getSpriteDef } from "../render/sprites";
import { walkCost } from "./navigation";
import type { Villager } from "./people";
import { SITES } from "./sites";
import { tileKey, type Tile } from "./tiles";
import { SAVAGE, SPECIES, type Creature } from "./wildlife";
import type { World } from "./world";

/*
 * Chaos gets into the animals. Nothing says so: the first sign is one of them
 * standing too still, in the wrong place, looking the wrong way.
 */

/** The first one turns up by this time, whatever happens. */
const FIRST_AFTER = DAY_SECONDS * 3.2;
/** Seconds between the chances of another turning. */
const EVERY = DAY_SECONDS;
/** The first of the great beasts comes no sooner than this, and others some days apart. */
const FIRST_GREAT = DAY_SECONDS * 5.5;
const GREAT_APART: [number, number] = [2, 3.5];
/** How often a great beast thinks again about where it is going. */
const ROVE = DAY_SECONDS * 0.15;
/** How far out a great beast that is leaving has to get before it is gone. */
const GONE = 38;
/** The most of each thing the great beasts leave that lies about at once. */
const MOST: Record<GrowthKind, number> = { moss: 6, pine: 14, fruit: 5 };
/** How often each is left, how many gatherings it holds and how many days it lasts. */
const LEAVINGS: Record<GrowthKind, { every: number; left: number; days: number }> = {
    moss: { every: DAY_SECONDS * 0.18, left: 3, days: 2 },
    pine: { every: DAY_SECONDS * 0.14, left: 2, days: 6 },
    fruit: { every: DAY_SECONDS * 0.3, left: 1, days: 1.5 },
};
/** The chance that eating lantern fruit brings the voices. */
const VOICES = 0.12;

const distance = (a: Tile, b: Tile) => Math.hypot(a.tx - b.tx, a.ty - b.ty);

/** The wild animal best suited to be taken: out of the way, but not out of reach. */
function candidate(world: World, near: Tile, from: number, to: number): Creature | null {
    const options = world.wildlife.creatures.filter((creature) => {
        const away = distance(creature.walker.tile, near);

        return (
            !creature.marked && creature.alive && creature.species !== "chicken" && away >= from && away <= to
        );
    });

    return options.length ? world.rng.pick(options) : null;
}

function turn(world: World): boolean {
    const outbreaks = world.chaos.outbreaks.active;
    const source = outbreaks.length ? world.rng.pick(outbreaks) : null;
    const creature = source ? candidate(world, source, 0, 18) : candidate(world, world.site, 13, 40);

    if (creature) {
        world.wildlife.mark(creature);

        const breeds = BREED_IDS.filter((id) => BREEDS[id].species === creature.species);

        // The biggest and the gentlest do not stay mere animals for long.
        if (breeds.length && world.rng.chance(0.5)) {
            const breed = world.rng.pick(breeds);

            creature.breed = breed;
            creature.spared = BREEDS[breed].spared;
            creature.since = world.elapsed;
        }
    }

    return !!creature;
}

export class Beasts {
    /** Whether one has ever turned. */
    seen = false;
    /** When the next of the great beasts is due. */
    due = FIRST_GREAT;
    /** What the great ones have left lying or growing. */
    growths: Growth[] = [];
    private wait = EVERY;
    private scarring = 0;
    private left = new WeakMap<Creature, number>();
    private roved = new WeakMap<Creature, number>();

    update(world: World, delta: number) {
        if (!this.seen && world.elapsed > FIRST_AFTER) {
            this.seen = turn(world);
        }

        const haste = world.conditions.violet ? 2.5 : 1;

        this.wait -= delta * haste;

        if (this.wait <= 0) {
            this.wait = EVERY * world.rng.range(0.7, 1.3);

            const { level } = world.chaos;
            const most = 1 + Math.floor(level / 45);
            const turned = world.wildlife.beasts.filter((beast) => !beast.breed).length;

            if (this.seen && turned < most && world.rng.chance((level - 25) / 130)) {
                turn(world);
            }
        }

        if (
            !world.finale.begun &&
            world.elapsed >= this.due &&
            !world.wildlife.beasts.some((beast) => beast.breed)
        ) {
            this.arrive(world, world.rng.pick(BREED_IDS));
        }

        this.scarring += delta;

        const scars = this.scarring > 30;

        if (scars) {
            this.scarring = 0;
        }

        for (const beast of [...world.wildlife.beasts]) {
            if (scars) {
                const { tx, ty } = beast.walker.tile;

                world.chaos.scar(tx, ty, 0.03);
            }

            if (beast.breed) {
                this.behave(world, beast, beast.breed);
            } else if (!inGrace(world.elapsed) && !beast.spent) {
                this.harm(world, beast);
            }
        }

        this.release(world);
        this.settle(world);
    }

    /** Brings one of the great beasts in from the wild. Nothing is said of it. */
    arrive(world: World, breed: BreedId, at?: Tile): Creature | null {
        const { species } = BREEDS[breed];
        const costOf = walkCost(world.settlement, SPECIES[species]!.size);
        let tile = at ?? null;

        for (let attempt = 0; attempt < 12 && !tile; attempt++) {
            const spot = spotNear(world, world.site, 22, 30);

            tile = spot && costOf(spot.tx, spot.ty) !== Infinity ? spot : null;
        }

        if (!tile) {
            return null;
        }

        this.due = world.elapsed + DAY_SECONDS * world.rng.range(...GREAT_APART);
        this.seen = true;

        return world.wildlife.summon(species, tile, breed, world.elapsed);
    }

    /** Whether the old oak is near enough to steady the village. */
    oakNear(world: World): boolean {
        return world.wildlife.beasts.some(
            (beast) => beast.breed === "oldoak" && distance(beast.walker.tile, world.site) < 24,
        );
    }

    /** Where a great beast would be next, by its kind and the hour. */
    private rove(world: World, beast: Creature, breed: BreedId) {
        const { site, rng } = world;
        const away = distance(beast.walker.tile, site);

        if (world.elapsed - beast.since > BREEDS[breed].stays * DAY_SECONDS) {
            const { tx, ty } = beast.walker.tile;
            const scale = 60 / Math.max(1, away);

            beast.bound = { tx: site.tx + (tx - site.tx) * scale, ty: site.ty + (ty - site.ty) * scale };

            return;
        }

        // The old oak picks its ground once and keeps to it.
        if (breed === "oldoak" && beast.bound && distance(beast.bound, site) < 14) {
            return;
        }

        const about = (from: number, to: number): Tile => {
            const angle = rng.range(0, Math.PI * 2);
            const reach = rng.range(from, to);

            return { tx: site.tx + Math.cos(angle) * reach, ty: site.ty + Math.sin(angle) * reach };
        };

        if (breed === "mossback") {
            beast.bound = about(2, 8);
        } else if (breed === "pineridge") {
            beast.bound = about(6, 12);
        } else if (breed === "oldoak") {
            beast.bound = about(8, 11);
        } else if (breed === "burntip") {
            const targets = [...world.settlement.buildings.values()].filter(flammable);

            beast.bound = world.conditions.night && targets.length ? rng.pick(targets) : about(13, 18);
        } else if (breed === "wisp") {
            beast.bound = world.villagers.some((villager) => villager.lured === beast.id)
                ? about(24, 30)
                : about(6, 13);
        } else {
            beast.bound = about(5, 11);
        }
    }

    /** Leaves something where a beast stands, if it is time and there is room. */
    private leave(world: World, beast: Creature, kind: GrowthKind) {
        const rules = LEAVINGS[kind];

        if (world.elapsed - (this.left.get(beast) ?? beast.since) < rules.every) {
            return;
        }

        const here = beast.walker.tile;
        const tile = { tx: here.tx + world.rng.int(-2, 2), ty: here.ty + world.rng.int(-1, 2) };

        if (
            this.growths.filter((growth) => growth.kind === kind).length >= MOST[kind] ||
            !this.open(world, tile)
        ) {
            return;
        }

        this.left.set(beast, world.elapsed);
        this.sprout(world, kind, tile);
    }

    private open(world: World, { tx, ty }: Tile): boolean {
        const ground = world.terrain.at(tx, ty);
        const under = world.settlement.buildingAt(tx, ty);

        return (
            !ground.water &&
            !ground.steep &&
            (!under || under.type === "crop-plot") &&
            !this.growths.some((growth) => growth.tx === tx && growth.ty === ty)
        );
    }

    /** Puts something down on a tile, with whatever that does to what is there. */
    sprout(world: World, kind: GrowthKind, { tx, ty }: Tile) {
        const { left, days } = LEAVINGS[kind];

        this.growths.push({ kind, tx, ty, left, until: world.elapsed + DAY_SECONDS * days });

        if (kind === "pine" && !inGrace(world.elapsed)) {
            const under = world.settlement.buildingAt(tx, ty);

            if (world.settlement.washOut(tileKey(tx, ty))) {
                world.log("A pine has pushed up through the path.", "bad");
            }

            if (under?.crop && (under.crop.growth || under.crop.loads)) {
                under.crop.growth = 0;
                under.crop.loads = 0;
                world.log("Pines have sprung up through a field.", "bad");
            }
        }
    }

    /** The sprung pine on a tile, if there is one. */
    pineAt({ tx, ty }: Tile): Growth | undefined {
        return this.growths.find((growth) => growth.kind === "pine" && growth.tx === tx && growth.ty === ty);
    }

    /** Asks for the sprung pines on some tiles to come down, or calls that off. Returns how many changed. */
    orderPines(tiles: Tile[], ordered: boolean): number {
        let changed = 0;

        for (const tile of tiles) {
            const pine = this.pineAt(tile);

            if (pine && !!pine.ordered !== ordered) {
                pine.ordered = ordered || undefined;
                changed++;
            }
        }

        return changed;
    }

    /** One gathering from what a beast left. */
    gather(world: World, growth: Growth) {
        // One that was ordered down comes out roots and all.
        growth.left = growth.ordered ? 0 : growth.left - 1;

        if (growth.kind === "fruit") {
            world.stock.flux += 1;

            if (!inGrace(world.elapsed) && world.rng.chance(VOICES)) {
                world.chaos.outbreaks.start(world, "whispers");
            }
        }

        if (growth.left <= 0) {
            this.growths = this.growths.filter((other) => other !== growth);
        }
    }

    /** What each of the great ones does. */
    private behave(world: World, beast: Creature, breed: BreedId) {
        const age = world.elapsed - beast.since;
        const here = beast.walker.tile;
        const leaving = age > BREEDS[breed].stays * DAY_SECONDS;

        if (leaving && (distance(here, world.site) > GONE || age > (BREEDS[breed].stays + 1) * DAY_SECONDS)) {
            world.wildlife.remove(beast, Infinity);

            return;
        }

        if (world.elapsed - (this.roved.get(beast) ?? -ROVE) >= ROVE) {
            this.roved.set(beast, world.elapsed);
            this.rove(world, beast, breed);
        }

        if (beast.stalked > 0) {
            return;
        }

        const harmful = !inGrace(world.elapsed);

        if (breed === "mossback") {
            this.leave(world, beast, "moss");

            if (harmful && !beast.spent) {
                this.overgrow(world, beast);
            }
        } else if (breed === "pineridge") {
            if (!beast.walker.moving) {
                this.leave(world, beast, "pine");
            }
        } else if (breed === "lanternfruit") {
            this.leave(world, beast, "fruit");
        } else if (breed === "oldoak") {
            if (beast.spared) {
                this.daunt(world, beast);
            }
        } else if (harmful && world.conditions.night && !beast.spent) {
            if (breed === "burntip") {
                this.kindle(world, beast);
            } else {
                this.lure(world, beast);
            }
        }
    }

    private overgrow(world: World, beast: Creature) {
        const here = { ...beast.walker.tile, width: 1, height: 1 };
        const brushed = [...world.settlement.buildings.values()].find(
            (building) =>
                !building.site &&
                !building.stilled &&
                building.type !== "campfire" &&
                !SCENERY.includes(building.type) &&
                gapBetween(here, building) <= 1,
        );

        if (brushed) {
            brushed.stilled = { until: world.elapsed + DAY_SECONDS * 0.35, by: "moss" };
            beast.spent = DAY_SECONDS * 0.25;
            world.log(
                `The ${getSpriteDef(brushed.type).name.toLowerCase()} is overgrown and stands idle.`,
                "bad",
            );
        }
    }

    private daunt(world: World, beast: Creature) {
        for (const villager of world.villagers) {
            if (
                !villager.indoors &&
                !villager.hurt &&
                villager.mission === null &&
                !villager.upset &&
                distance(villager.walker.tile, beast.walker.tile) <= 2.2
            ) {
                villager.sulk(25, "Backing away from the old oak");
            }
        }
    }

    private kindle(world: World, beast: Creature) {
        const here = { ...beast.walker.tile, width: 1, height: 1 };
        const near = [...world.settlement.buildings.values()].find(
            (building) => flammable(building) && gapBetween(here, building) <= 2,
        );

        if (near && world.rng.chance(0.5)) {
            world.chaos.ignite(world, near);
        }

        if (near) {
            beast.spent = DAY_SECONDS * 0.2;
        }
    }

    private lure(world: World, beast: Creature) {
        const follower = world.villagers.find(
            (villager) =>
                !villager.indoors &&
                !villager.hurt &&
                !villager.errand &&
                !villager.load &&
                villager.mission === null &&
                villager.lured === null &&
                !["warden", "hunter", "explorer"].includes(villager.job) &&
                distance(villager.walker.tile, beast.walker.tile) <= 8,
        );

        if (follower) {
            follower.lure(beast.id);
            beast.spent = DAY_SECONDS * 0.9;
            this.roved.delete(beast);
            world.log(`${follower.name} has wandered off after some lights.`, "bad");
        }
    }

    /** Lets go of those who followed the lights, once day breaks or the lights are gone. */
    private release(world: World) {
        for (const villager of world.villagers) {
            if (villager.lured === null) {
                continue;
            }

            const beast = world.wildlife.beasts.find((entry) => entry.id === villager.lured);

            if (beast && world.conditions.night && !villager.hurt) {
                continue;
            }

            villager.lure(null);
            this.recall(world, villager, !!beast);
        }
    }

    private recall(world: World, villager: Villager, daybreak: boolean) {
        const unseen = world.sites
            .filter((place) => !world.looted.has(place.id) && !world.fog.knows(place.tx, place.ty))
            .sort((a, b) => distance(a, villager.walker.tile) - distance(b, villager.walker.tile))[0];

        if (daybreak && unseen && world.rng.chance(0.5)) {
            world.fog.reveal(unseen.tx, unseen.ty, 10);

            const found = SITES[unseen.kind].name.toLowerCase();

            world.log(
                `${villager.name} is back, having seen a ${found} ${whereabouts(world, unseen)}.`,
                "good",
            );
        } else {
            world.log(`${villager.name} is back, remembering nothing.`);
        }
    }

    /** Clears away what has had its time or been built over. */
    private settle(world: World) {
        this.growths = this.growths.filter((growth) => {
            const under = world.settlement.buildingAt(growth.tx, growth.ty);

            return growth.until > world.elapsed && (!under || under.type === "crop-plot");
        });

        for (const building of world.settlement.buildings.values()) {
            if (building.stilled && building.stilled.until <= world.elapsed) {
                building.stilled = undefined;
            }
        }
    }

    /** What a marked beast does when it gets among people or crops. */
    private harm(world: World, beast: Creature) {
        const here = beast.walker.tile;

        if (SAVAGE.includes(beast.species)) {
            const bold = world.conditions.night || world.chaos.level > 50;
            const victim = world.villagers.find(
                (villager) => !villager.indoors && distance(villager.walker.tile, here) <= 1.5,
            );

            if (!victim || !bold) {
                return;
            }

            beast.spent = DAY_SECONDS * 1.2;

            // Those who keep order see it coming, and so does anyone out hunting it.
            if (victim.job !== "warden" && victim.job !== "hunter") {
                world.injure(victim, `was set upon by a ${beast.species} that was not right`);
            }

            return;
        }

        const plot = world.settlement
            .finished("crop-plot")
            .find((entry) => distance(entry, here) < 4 && entry.crop!.growth + entry.crop!.loads > 0.3);

        if (plot) {
            // Having done its work it drifts off, and is a while in coming back.
            beast.spent = DAY_SECONDS * 2;
            plot.crop!.growth = 0;
            plot.crop!.loads = 0;
            world.log("A wheat plot has been trampled flat in a perfect circle.", "bad");
        }
    }

    /** A marked beast brought down or driven off gives up the Flux in it. */
    static yieldOf(beast: Creature): number {
        if (beast.breed) {
            return Math.ceil(BREEDS[beast.breed].flux / 2);
        }

        return beast.species === "mammoth" ? 4 : beast.species === "hare" ? 1 : 2;
    }
}
