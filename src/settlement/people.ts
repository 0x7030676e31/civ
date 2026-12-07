import { seatsAbout } from "./evening";
import { tileOf } from "./tiles";
import { OUTBREAKS, within } from "../chaos/outbreaks";
import { CROPS } from "../game/crops";
import { HASTE } from "../balance/expedition";
import { LEVELS, levelOf } from "../balance/levels";
import { SITES } from "./sites";
import { journey, type Errand } from "./travel";
import type { Rng } from "../core/rng";
import type { Job } from "../game/jobs";
import type { Resource } from "../game/resources";
import type { Conditions } from "./conditions";
import { findPath, walkCost } from "./navigation";
import { doorOf, type Building } from "./settlement";
import { tileCenter, type Tile } from "./tiles";
import { Walker } from "./walker";
import { decide, deliver, homes, middleOf, nearestFire, standBy, type Plan } from "./work";
import type { World } from "./world";

export interface Load {
    resource: Resource;
    amount: number;
    /** The building site it is meant for, if any. */
    site?: number;
    /** Meant for planned roads or foundations. */
    plan?: boolean;
}

/** How long it takes to gather seed, and to search an old place. */
const GATHER_SECONDS = 15;
const SEARCH_SECONDS = 25;
/** The trades that bring something home from the country. */
const GATHERS: Job[] = ["woodcutter", "stonecutter", "forager", "farmer", "fisher", "hunter", "flux-weaver"];
/** How long a long walk may go without coming any nearer before it is given up. */
const PATIENCE = 60;

/** Flux is worked by night, so its weavers keep other hours. */
const NIGHT_JOBS: Job[] = ["flux-weaver", "explorer"];

export const NAMES = [
    "Aldo",
    "Brida",
    "Cai",
    "Edda",
    "Garrit",
    "Ilse",
    "Kerr",
    "Linnet",
    "Odo",
    "Sela",
    "Torin",
    "Ysolde",
    "Ada",
    "Bram",
    "Cleo",
    "Dara",
    "Edric",
    "Fenn",
    "Greta",
    "Hale",
    "Iris",
    "Joren",
    "Kaia",
    "Lior",
    "Mara",
    "Nils",
    "Orla",
    "Perrin",
    "Quin",
    "Rhea",
    "Soren",
    "Tamsin",
    "Ulf",
    "Vera",
    "Wren",
    "Yara",
];

export class Villager {
    readonly walker: Walker;
    working = false;
    /** Asleep or sheltering indoors, and so out of sight. */
    indoors: Building | null = null;
    load: Load | null = null;
    /** What they are up to, in words. */
    activity = "Looking around";

    /** Seconds of rest still needed to get over an injury. */
    hurt = 0;
    /** Seconds spent working at the present trade. Changing trade starts it over. */
    experience = 0;
    /** The highest level the age allows, kept up to date by the world. */
    cap = 1;
    /** The building whose fire they are fighting, if any. */
    fighting: number | null = null;
    /** The outbreak they have been sent to contain, if any. */
    mission: number | null = null;
    /** The beast whose lights they have gone after, if any. */
    lured: number | null = null;
    /** Sat by the fire of an evening. */
    sitting = false;
    /** How high the seat holds them, in pixels. */
    seatLift = 0;
    /** What they must be drawn in front of while sat on it, as the foot of its picture. */
    seatOver = 0;
    /** Seeds they have gone out to fetch, if any. */
    errand: Errand | null = null;

    private sulking = 0;
    /** Errands in a row that could not be reached. */
    private lost = 0;
    /** On the long way back from somewhere far. */
    private straggling = false;
    /** The goal of a long walk, the nearest it has come, and how long since it came nearer. */
    private quest = "";
    private closest = Infinity;
    private adrift = 0;
    /** Where an explorer is making for. */
    private heading: Tile | null = null;
    private failures = 0;
    private plan: Plan | null = null;
    /** Seconds left of the work at the destination; null while still walking there. */
    private remaining: number | null = null;
    private pause: number;
    private refuge: Building | null = null;

    constructor(
        readonly id: number,
        readonly name: string,
        public job: Job,
        start: Tile,
        readonly phase: number,
        private rng: Rng,
    ) {
        this.walker = new Walker(tileCenter(start.tx, start.ty), rng.range(22, 29), "small");
        this.walker.gait = phase;
        this.pause = rng.range(0, 2);
    }

    /** Which sprite shows this person. */
    get look(): string {
        return this.job;
    }

    /** Their level in the present trade: what they have done, held back by what the age allows. */
    get level(): number {
        return levelOf(this.experience, this.cap);
    }

    /** Learns by doing. */
    train(seconds: number) {
        if (this.job !== "idle") {
            this.experience += seconds;
        }
    }

    assign(job: Job) {
        if (job === this.job) {
            return;
        }

        this.job = job;
        // A new trade is begun from the start.
        this.experience = 0;
        this.drop();
        this.pause = 0.3;
    }

    /** Abandons the present plan, releasing anything it had reserved. */
    drop() {
        this.plan?.cancel?.();
        this.plan = null;
        this.remaining = null;
        this.working = false;
        this.walker.stop();
    }

    /**
     * Whether a long walk has long stopped getting anywhere. Walking a leg at a time
     * round an obstacle can go back and forth for ever without any one leg failing.
     */
    private stalled(goal: Tile, delta: number): boolean {
        const quest = `${goal.tx},${goal.ty}`;
        const away = Math.hypot(this.walker.tile.tx - goal.tx, this.walker.tile.ty - goal.ty);

        if (quest !== this.quest || away < this.closest - 2) {
            this.quest = quest;
            this.closest = away;
            this.adrift = 0;

            return false;
        }

        this.adrift += delta;

        if (this.adrift < PATIENCE) {
            return false;
        }

        this.quest = "";

        return true;
    }

    /** Sends them to an outbreak, or calls them back. */
    send(mission: number | null) {
        this.sitting = false;
        this.mission = mission;
        this.drop();
        this.sulking = 0;
        this.indoors = null;
        this.refuge = null;
        this.pause = 0;
    }

    /** Sends them off after a beast's lights, or brings them to themselves. */
    lure(beast: number | null) {
        this.sitting = false;
        this.lured = beast;
        this.drop();
        this.sulking = 0;
        this.indoors = null;
        this.refuge = null;
        this.pause = 0;
        this.activity = beast === null ? "Coming to their senses" : "Following the lights";
    }

    /** Trails after the lights they have taken to. */
    private follow(world: World, delta: number): boolean {
        const beast = world.wildlife.beasts.find((entry) => entry.id === this.lured);

        if (!beast) {
            return false;
        }

        const here = this.walker.tile;
        const there = beast.walker.tile;

        if (!this.walker.moving && Math.hypot(there.tx - here.tx, there.ty - here.ty) > 2) {
            this.walker.goTo(world.settlement, there, 400);
        }

        this.walker.update(world.settlement, delta);

        return true;
    }

    /** Goes to the outbreak they were sent to and works at its edge. */
    private tend(world: World, delta: number): boolean {
        if (this.mission === null) {
            return false;
        }

        const outbreak = world.chaos.outbreaks.find(this.mission);

        if (!outbreak || outbreak.anchored || this.hurt) {
            this.send(null);

            return false;
        }

        const here = this.walker.tile;
        const name = OUTBREAKS[outbreak.kind].name.toLowerCase();

        if (Math.hypot(here.tx - outbreak.tx, here.ty - outbreak.ty) <= 2.5 && !this.walker.moving) {
            this.walker.lookAt(...middleOf({ ...outbreak, width: 1, height: 1 }));
            this.working = true;
            this.activity = `Containing the ${name}`;

            return true;
        }

        this.working = false;
        this.activity = `Heading to the ${name}`;

        if (!this.walker.moving) {
            this.pause -= delta;

            if (this.pause <= 0) {
                // Each takes their own side of it.
                const side = this.id * 2.4;
                const spot = {
                    tx: outbreak.tx + Math.round(Math.cos(side) * 1.6),
                    ty: outbreak.ty + Math.round(Math.sin(side) * 1.6),
                };

                if (!this.walker.goTo(world.settlement, spot, 9000)) {
                    this.walker.goTo(world.settlement, outbreak, 9000);
                    this.pause = 2;
                }
            }
        }

        this.walker.update(world.settlement, delta);

        return true;
    }

    sendFor(errand: Errand | null) {
        this.errand = errand;
        this.send(null);
    }

    /** Where an errand leads, and what to call it. */
    private bound(world: World, errand: Errand): { tile: Tile; name: string } | null {
        if (errand.crop) {
            const patch = world.patches[errand.crop];

            return patch ? { tile: patch, name: `wild ${CROPS[errand.crop].name.toLowerCase()}` } : null;
        }

        const place = world.sites.find((entry) => entry.id === errand.site);

        return place ? { tile: place, name: `the ${SITES[place.kind].name.toLowerCase()}` } : null;
    }

    /** Walks out to a wild patch or an old place, does what is to be done there and comes home. */
    private seek(world: World, delta: number): boolean {
        const { errand } = this;

        if (!errand) {
            return false;
        }

        const target = this.bound(world, errand);

        if (!target || this.hurt) {
            // Whatever was already in hand still counts.
            if (errand.haul) {
                world.unpack(this, errand.haul);
            }

            this.sendFor(null);

            return false;
        }

        const home = { tx: world.site.tx, ty: world.site.ty + 2 };

        this.activity = errand.back ? `Coming home from ${target.name}` : `Travelling to ${target.name}`;
        this.working = false;
        this.pause -= delta;

        const goal = errand.back ? home : target.tile;
        const progress =
            this.pause > 0 && !this.walker.moving
                ? "going"
                : journey(world, this.walker, goal, this.failures);

        if (progress === "arrived") {
            this.failures = 0;

            if (errand.back) {
                this.errand = null;

                if (errand.crop) {
                    world.learn(errand.crop);
                } else if (errand.haul) {
                    world.unpack(this, errand.haul);
                }

                return false;
            }

            // What waits at an old place is met before it is searched.
            if (errand.site && !errand.faced) {
                const waiting = world.facing(this, delta);

                if (waiting) {
                    this.working = !!world.stanceOf(this.id)?.strike;
                    this.activity = waiting;

                    return true;
                }

                // It may have gone badly: the party is turning back, or this one is hurt.
                if (errand.back || this.hurt) {
                    return true;
                }
            }

            this.working = true;
            this.activity = errand.crop ? "Gathering seed" : `Searching ${target.name}`;
            this.walker.lookAt(...middleOf({ ...target.tile, width: 1, height: 1 }));
            this.remaining = (this.remaining ?? (errand.crop ? GATHER_SECONDS : SEARCH_SECONDS)) - delta;
            this.train(delta);

            if (this.remaining <= 0) {
                this.remaining = null;

                if (errand.site) {
                    world.searched(this);
                }

                errand.back = true;
            }

            return true;
        }

        if (progress === "lost") {
            this.pause = 2;
            this.failures++;
        }

        if (this.failures > 6 || (progress === "going" && this.stalled(goal, delta))) {
            this.failures = 0;

            if (!errand.back) {
                errand.back = true;
                world.log(`${this.name} could not find a way to ${target.name} and turned back.`, "bad");
            } else {
                // Rather than be lost for good, they find their own way in the end.
                const camp = tileCenter(home.tx, home.ty);

                this.walker.x = camp.x;
                this.walker.y = camp.y;
            }
        }

        this.walker.update(world.settlement, delta);

        return true;
    }

    /**
     * Somebody a long way out with no journey to make walks home a leg at a time:
     * looking for the whole way at once, to bed or to work, would be very slow.
     */
    private comeHome(world: World, delta: number): boolean {
        const here = this.walker.tile;
        const away = Math.hypot(here.tx - world.site.tx, here.ty - world.site.ty);
        const roaming = this.job === "explorer" && !this.hurt;

        if (roaming || this.errand || away < (this.straggling ? 12 : 45)) {
            this.straggling = false;

            return false;
        }

        if (!this.straggling) {
            this.drop();
            this.straggling = true;
            this.indoors = null;
            this.refuge = null;
        }

        this.activity = "Making their way home";
        this.pause -= delta;

        if (this.pause <= 0 || this.walker.moving) {
            const door = { tx: world.site.tx, ty: world.site.ty + 2 };
            const progress = journey(world, this.walker, door, this.failures);

            if (progress === "lost") {
                this.pause = 2;
                this.failures++;
            }

            if (this.failures > 6 || (progress === "going" && this.stalled(door, delta))) {
                const camp = tileCenter(door.tx, door.ty);

                this.failures = 0;
                this.walker.x = camp.x;
                this.walker.y = camp.y;
            }
        }

        this.walker.update(world.settlement, delta);

        return true;
    }

    /** Explorers make for the edge of what is known, one patch of cloud after another. */
    private roam(world: World, delta: number): boolean {
        if (this.job !== "explorer" || this.load || this.hurt) {
            this.heading = null;

            return false;
        }

        this.working = false;
        this.pause -= delta;
        this.heading ??= world.frontierFor(this);

        if (!this.heading) {
            this.activity = "Has seen all there is to see";

            return false;
        }

        this.activity = "Exploring";
        this.train(delta);

        if (this.pause <= 0 || this.walker.moving) {
            const progress = journey(world, this.walker, this.heading, this.failures);

            if (progress === "arrived" || world.fog.knows(this.heading.tx, this.heading.ty)) {
                this.heading = null;
                this.failures = 0;
            } else if (this.stalled(this.heading, delta)) {
                world.giveUp(this.heading);
                this.heading = null;
                this.failures = 0;
            } else if (progress === "lost") {
                this.pause = 1.5;

                if (++this.failures > 4) {
                    this.heading = null;
                    this.failures = 0;
                }
            }
        }

        this.walker.update(world.settlement, delta);

        return true;
    }

    /** Whether they have stopped work for a while. */
    get upset(): boolean {
        return this.sulking > 0;
    }

    /** Stops work for a while. */
    sulk(seconds: number, activity = "Sulking after a quarrel") {
        this.sitting = false;
        this.drop();
        this.sulking = seconds;
        this.activity = activity;
    }

    wound(seconds: number) {
        this.sitting = false;
        this.drop();
        this.hurt = seconds;
        this.pause = 0;
        this.refuge = null;
        this.indoors = null;
    }

    /** Drops everything to fight the nearest fire, if there is one and this is their business. */
    private respond(world: World, delta: number): boolean {
        const willing = this.job === "warden" || this.job === "idle" || this.job === "builder";
        const fire = willing && !this.hurt && !this.load ? nearestFire(world, this.walker.tile) : null;

        if (!fire) {
            if (this.fighting !== null) {
                this.fighting = null;
                this.working = false;
                this.pause = 0.5;
            }

            return false;
        }

        const spot = standBy(world, fire, this.walker.tile);
        const here = this.walker.tile;

        if (Math.abs(here.tx - spot.tx) <= 1 && Math.abs(here.ty - spot.ty) <= 1 && !this.walker.moving) {
            this.fighting = fire.id;
            this.working = true;
            this.walker.lookAt(...middleOf(fire));
            this.activity = "Fighting the fire";

            return true;
        }

        if (!this.walker.moving) {
            this.drop();
            this.pause -= delta;

            if (this.pause <= 0 && !this.walker.goTo(world.settlement, spot, 7000)) {
                this.pause = 3;
            }
        }

        this.activity = "Running to the fire";
        this.walker.update(world.settlement, delta);

        return true;
    }

    /** Between dark and bed, whoever is about drifts to the fire and sits down by it. */
    private gather(world: World, delta: number): boolean {
        const { conditions, sky } = world;
        const evening =
            conditions.night && !conditions.storm && sky.hour > 12 && sky.hour < 22.5 && !world.finale.trial;
        // Whatever is still in hand at nightfall is set down beside them till morning.
        const free = !this.hurt && this.mission === null && !this.errand && !NIGHT_JOBS.includes(this.job);
        const place = evening && free ? seatsAbout(world)[world.villagers.indexOf(this)] : undefined;

        if (!place) {
            this.sitting = false;

            return false;
        }

        if (this.sitting) {
            return true;
        }

        if (this.plan) {
            this.drop();
        }

        this.indoors = null;
        this.refuge = null;
        this.activity = "Sitting by the fire";

        const tile = tileOf(place.x, place.y);
        const here = this.walker.tile;

        if (Math.abs(here.tx - tile.tx) <= 1 && Math.abs(here.ty - tile.ty) <= 1 && !this.walker.moving) {
            this.walker.x = place.x;
            this.walker.y = place.y;
            this.walker.facing = place.facing;
            this.walker.flip = place.flip;
            this.sitting = true;
            this.seatLift = place.lift;
            this.seatOver = place.over ?? 0;

            return true;
        }

        if (!this.walker.moving) {
            this.pause -= delta;

            if (this.pause <= 0 && !this.walker.goTo(world.settlement, tile, 4000)) {
                this.pause = 3;
            }
        }

        this.walker.update(world.settlement, delta);

        return true;
    }

    private wantsCover(conditions: Conditions, sleepless: boolean): boolean {
        if (this.hurt > 0) {
            return true;
        }

        // Nobody sleeps through a trial.
        return conditions.storm || (!sleepless && conditions.night && !NIGHT_JOBS.includes(this.job));
    }

    update(world: World, delta: number) {
        const { conditions } = world;
        const vigour = world.hunger > 0.25 ? 0.8 : 1;

        this.cap = LEVELS.cap(world.era);
        const limp = this.hurt > 0 ? 0.6 : 1;

        const { tx, ty } = this.walker.tile;
        const troubled = world.chaos.outbreaks.active.find((entry) => within(entry, tx, ty));
        // Chaos underfoot drags at those who were not sent to face it.
        const drag = troubled && this.mission === null ? (troubled.kind === "timepocket" ? 0.5 : 0.7) : 1;
        const travelling = this.errand || this.job === "explorer";
        const hasty = this.errand && !this.errand.crop && !this.errand.guard ? HASTE : 1;
        const stride = (travelling && world.has("wayfinding") ? 1.25 : 1) * hasty;

        this.walker.footing = {
            pace: conditions.pace * vigour * limp * drag * stride,
            pavedPace: conditions.pavedPace * vigour * limp * drag * stride,
        };
        this.hurt = Math.max(0, this.hurt - delta);

        if (
            this.follow(world, delta) ||
            this.respond(world, delta) ||
            this.tend(world, delta) ||
            this.seek(world, delta) ||
            this.comeHome(world, delta) ||
            this.roam(world, delta)
        ) {
            this.sitting = false;
            this.indoors = null;
            this.refuge = null;

            return;
        }

        if (this.sulking > 0) {
            this.sulking -= delta;

            return;
        }

        if (this.gather(world, delta)) {
            return;
        }

        if (this.wantsCover(conditions, !!world.finale.trial)) {
            this.takeCover(world, delta);

            return;
        }

        if (this.indoors || this.refuge) {
            this.indoors = null;
            this.refuge = null;
            // People do not all step out of their doors in the same instant.
            this.pause = this.rng.range(0, 6);
        }

        this.walker.update(world.settlement, delta);

        if (this.plan) {
            // The whispering makes it hard to keep one's mind on a task.
            const muddled = ["whispers", "timepocket", "echo"].includes(troubled?.kind ?? "");

            this.carryOut(this.plan, muddled ? delta * 0.5 : delta);

            return;
        }

        if (this.walker.moving) {
            return;
        }

        this.pause -= delta;

        if (this.pause <= 0) {
            this.choose(world);
        }
    }

    private choose(world: World) {
        const decision = this.load ? deliver(world, this) : decide(world, this, this.job);

        if (typeof decision === "string") {
            this.activity = decision;
            this.pause = this.rng.range(3, 7);
            this.stroll(world);

            return;
        }

        const here = this.walker.tile;
        const alreadyThere = here.tx === decision.tile.tx && here.ty === decision.tile.ty;

        if (!alreadyThere && !this.walker.goTo(world.settlement, decision.tile, 7000)) {
            decision.cancel?.();
            this.activity = "Cannot find a way there";
            // Each failure in a row is waited out for longer: looking for a way that is not there is costly.
            this.failures = Math.min(8, this.failures + 1);
            this.pause = this.rng.range(2, 5) * this.failures;
            this.stroll(world);
            this.rescue(world);

            return;
        }

        this.lost = 0;
        this.failures = 0;
        this.plan = decision;
        this.remaining = null;
        this.activity = decision.label;
    }

    /** Somebody walled in, who can no longer get back to camp, is helped out. */
    private rescue(world: World) {
        if (++this.lost < 4) {
            return;
        }

        this.lost = 0;

        const camp = tileCenter(world.site.tx, world.site.ty + 2);

        if (!findPath(this.walker.tile, world.site, walkCost(world.settlement, "small"), 7000)) {
            this.walker.stop();
            this.walker.x = camp.x;
            this.walker.y = camp.y;
        }
    }

    private carryOut(plan: Plan, delta: number) {
        if (this.walker.moving) {
            return;
        }

        if (this.remaining === null) {
            const here = this.walker.tile;

            // The way was blocked part of the way there.
            if (Math.abs(here.tx - plan.tile.tx) > 1 || Math.abs(here.ty - plan.tile.ty) > 1) {
                this.drop();
                this.pause = 1;

                return;
            }

            this.remaining = plan.seconds;

            // People turn to whatever they are working on.
            if (plan.look) {
                this.walker.lookAt(plan.look.x, plan.look.y);
            } else {
                this.walker.facing = plan.facing;
                this.walker.flip = false;
            }

            this.working = plan.busy;
        }

        // The practised work faster, and work teaches.
        this.remaining -= delta * (plan.busy ? 1 + LEVELS.speed * (this.level - 1) : 1);

        if (plan.busy) {
            this.train(delta);
        }

        if (this.remaining <= 0) {
            const before = this.load;

            this.plan = null;
            this.remaining = null;
            this.working = false;
            this.pause = 0.2;
            plan.finish();

            // The practised bring home a little more now and then.
            if (
                this.load &&
                this.load !== before &&
                !this.load.plan &&
                !this.load.site &&
                GATHERS.includes(this.job)
            ) {
                if (this.rng.chance(LEVELS.extra * (this.level - 1))) {
                    this.load.amount += 1;
                }
            }
        }
    }

    /** A short walk near the middle of the settlement while there is nothing to do. */
    private stroll(world: World) {
        const target = {
            tx: world.site.tx + this.rng.int(-6, 6),
            ty: world.site.ty + this.rng.int(-3, 5),
        };

        this.walker.goTo(world.settlement, target, 600);
    }

    /** Heads for home, or the campfire, goes in on arrival and stays there. */
    private takeCover(world: World, delta: number) {
        const { settlement } = world;

        if (this.indoors) {
            if (settlement.buildings.has(this.indoors.id)) {
                return;
            }

            // The roof has been taken down overhead.
            this.indoors = null;
            this.refuge = null;
        }

        if (!this.refuge || !settlement.buildings.has(this.refuge.id)) {
            this.drop();

            const open = homes(world);
            const shelters = open.length ? open : settlement.finished("campfire");

            this.refuge = shelters.length ? shelters[this.id % shelters.length]! : null;
            this.activity = "Heading for shelter";
            this.pause = 0;
        }

        if (!this.refuge) {
            this.activity = "Has nowhere to shelter";

            return;
        }

        this.walker.update(settlement, delta);

        if (this.walker.moving) {
            return;
        }

        const door = doorOf(this.refuge);
        const here = this.walker.tile;

        if (Math.abs(here.tx - door.tx) <= 0 && here.ty === door.ty) {
            if (this.refuge.type === "campfire") {
                this.activity = world.conditions.night ? "Dozing by the fire" : "Huddled by the fire";
            } else {
                this.indoors = this.refuge;
                this.activity = this.hurt
                    ? "Recovering"
                    : world.conditions.night
                      ? "Asleep"
                      : "Sheltering indoors";
            }

            return;
        }

        this.pause -= delta;

        if (this.pause <= 0) {
            this.walker.goTo(settlement, door, 7000);
            this.pause = this.rng.range(3, 6);
        }
    }
}
