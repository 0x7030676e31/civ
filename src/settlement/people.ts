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

/** Flux is worked by night, so its weavers keep other hours. */
const NIGHT_JOBS: Job[] = ["flux-weaver"];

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
    /** The building whose fire they are fighting, if any. */
    fighting: number | null = null;

    private sulking = 0;
    /** Errands in a row that could not be reached. */
    private lost = 0;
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

    assign(job: Job) {
        if (job === this.job) {
            return;
        }

        this.job = job;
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

    /** Stops work for a while. */
    sulk(seconds: number, activity = "Sulking after a quarrel") {
        this.drop();
        this.sulking = seconds;
        this.activity = activity;
    }

    wound(seconds: number) {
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

        const spot = standBy(world, fire);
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

    private wantsCover(conditions: Conditions): boolean {
        if (this.hurt > 0) {
            return true;
        }

        return conditions.storm || (conditions.night && !NIGHT_JOBS.includes(this.job));
    }

    update(world: World, delta: number) {
        const { conditions } = world;
        const vigour = world.hunger > 0.25 ? 0.8 : 1;

        const limp = this.hurt > 0 ? 0.6 : 1;

        this.walker.footing = {
            pace: conditions.pace * vigour * limp,
            pavedPace: conditions.pavedPace * vigour * limp,
        };
        this.hurt = Math.max(0, this.hurt - delta);

        if (this.respond(world, delta)) {
            this.indoors = null;
            this.refuge = null;

            return;
        }

        if (this.sulking > 0) {
            this.sulking -= delta;

            return;
        }

        if (this.wantsCover(conditions)) {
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
            this.carryOut(this.plan, delta);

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
            this.pause = this.rng.range(2, 5);
            this.stroll(world);
            this.rescue(world);

            return;
        }

        this.lost = 0;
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

        this.remaining -= delta;

        if (this.remaining <= 0) {
            this.plan = null;
            this.remaining = null;
            this.working = false;
            this.pause = 0.2;
            plan.finish();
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
