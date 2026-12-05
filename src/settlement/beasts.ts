import { DAY_SECONDS } from "../atmosphere/sky";
import { inGrace } from "../game/calendar";
import type { Tile } from "./tiles";
import { SAVAGE, type Creature } from "./wildlife";
import type { World } from "./world";

/*
 * Chaos gets into the animals. Nothing says so: the first sign is one of them
 * standing too still, in the wrong place, looking the wrong way.
 */

/** The first one turns up by this time, whatever happens. */
const FIRST_AFTER = DAY_SECONDS * 3.2;
/** Seconds between the chances of another turning. */
const EVERY = DAY_SECONDS;

const distance = (a: Tile, b: Tile) => Math.hypot(a.tx - b.tx, a.ty - b.ty);

/** The wild animal best suited to be taken: out of the way, but not out of reach. */
function candidate(world: World, near: Tile, from: number, to: number): Creature | null {
    const options = world.wildlife.creatures.filter((creature) => {
        const away = distance(creature.walker.tile, near);

        return (
            !creature.marked &&
            !creature.deadUntil &&
            creature.species !== "chicken" &&
            away >= from &&
            away <= to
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
    }

    return !!creature;
}

export class Beasts {
    /** Whether one has ever turned. */
    seen = false;
    private wait = EVERY;
    private scarring = 0;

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

            if (this.seen && world.wildlife.beasts.length < most && world.rng.chance((level - 25) / 130)) {
                turn(world);
            }
        }

        this.scarring += delta;

        const scars = this.scarring > 30;

        if (scars) {
            this.scarring = 0;
        }

        for (const beast of world.wildlife.beasts) {
            if (scars) {
                const { tx, ty } = beast.walker.tile;

                world.chaos.scar(tx, ty, 0.03);
            }

            if (!inGrace(world.elapsed) && !beast.spent) {
                this.harm(world, beast);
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
        return beast.species === "mammoth" ? 7 : beast.species === "hare" ? 2 : 4;
    }
}
