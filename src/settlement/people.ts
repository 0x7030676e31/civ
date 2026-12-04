import type { Rng } from "../core/rng";
import { standingTrees, walkCost } from "./navigation";
import { doorOf, placementOf, type Building, type Settlement } from "./settlement";
import { tileCenter, type Tile } from "./tiles";
import { Walker, type Facing } from "./walker";

/** Where each role goes to work: building types, or a feature of the land. */
const WORKPLACES: Record<string, string[]> = {
    forager: ["crop-plot"],
    woodcutter: ["tree", "woodpile"],
    hunter: ["wilds"],
    fisher: ["shore"],
    builder: ["workshop", "cottage", "round-hut", "hide-tent"],
    priest: ["temple", "campfire"],
    smith: ["smithy"],
    "flux-weaver": ["flux-altar"],
};

const ROLES = Object.keys(WORKPLACES);

export class Villager {
    readonly walker: Walker;
    working = false;

    private timer: number;
    /** Set while walking to a job, so that arriving starts the work. */
    private onArrival: { facing: Facing; flip: boolean } | null = null;
    private atHome = false;

    constructor(
        readonly role: string,
        start: Tile,
        readonly phase: number,
        private rng: Rng,
    ) {
        this.walker = new Walker(tileCenter(start.tx, start.ty), rng.range(20, 28), "small");
        this.walker.gait = phase;
        this.timer = rng.range(0, 3);
    }

    update(settlement: Settlement, shore: Tile[], center: Tile, delta: number) {
        this.walker.update(settlement, delta);

        if (this.walker.moving) {
            return;
        }

        if (this.onArrival) {
            this.walker.facing = this.onArrival.facing;
            this.walker.flip = this.onArrival.flip;
            this.working = true;
            this.timer = this.rng.range(5, 11);
            this.onArrival = null;

            return;
        }

        this.timer -= delta;

        if (this.timer > 0) {
            return;
        }

        this.working = false;
        this.atHome = !this.atHome;

        if (!(this.atHome ? this.visit(settlement, center) : this.goToWork(settlement, shore, center))) {
            this.timer = this.rng.range(1, 3);
        }
    }

    /** A stroll to somebody's door between spells of work. */
    private visit(settlement: Settlement, center: Tile): boolean {
        const buildings = [...settlement.buildings.values()].filter(
            (building) => placementOf(building.type) !== "street",
        );

        if (!buildings.length) {
            return this.walker.goTo(settlement, this.near(center, 6));
        }

        this.timer = this.rng.range(1, 4);

        return this.walker.goTo(settlement, doorOf(this.rng.pick(buildings)));
    }

    private goToWork(settlement: Settlement, shore: Tile[], center: Tile): boolean {
        const workplaces = WORKPLACES[this.role]!;
        const choice = this.rng.pick(workplaces);

        if (choice === "tree") {
            return this.goToTree(settlement, center);
        }

        if (choice === "shore") {
            return shore.length > 0 && this.arriveAt(settlement, this.rng.pick(shore), "down");
        }

        if (choice === "wilds") {
            return this.walker.goTo(settlement, this.near(center, 24));
        }

        const options: Building[] = [...settlement.buildings.values()].filter(
            (building) => building.type === choice,
        );

        if (!options.length) {
            return this.visit(settlement, center);
        }

        return this.arriveAt(settlement, doorOf(this.rng.pick(options)), "up");
    }

    private goToTree(settlement: Settlement, center: Tile): boolean {
        for (let attempt = 0; attempt < 40; attempt++) {
            const tree = this.near(center, 24);

            // Stand beside the tree, facing it.
            if (standingTrees(settlement, tree.tx + 1, tree.ty) > 0) {
                if (walkCost(settlement, "small")(tree.tx, tree.ty) < Infinity) {
                    return this.arriveAt(settlement, tree, "side");
                }
            }
        }

        return false;
    }

    private arriveAt(settlement: Settlement, tile: Tile, facing: Facing): boolean {
        const found = this.walker.goTo(settlement, tile, 4000);

        if (found) {
            this.onArrival = { facing, flip: false };
        }

        return found;
    }

    private near(center: Tile, radius: number): Tile {
        return {
            tx: center.tx + this.rng.int(-radius, radius),
            ty: center.ty + this.rng.int(-Math.round(radius * 0.7), Math.round(radius * 0.7)),
        };
    }
}

export function spawnVillagers(settlement: Settlement, center: Tile, rng: Rng): Villager[] {
    const doors = [...settlement.buildings.values()].map(doorOf);

    return Array.from({ length: 12 }, (_, index) => {
        const start = doors.length ? doors[index % doors.length]! : center;

        return new Villager(ROLES[index % ROLES.length]!, start, rng.range(0, 6), rng);
    });
}
