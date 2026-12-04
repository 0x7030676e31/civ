import type { Rng } from "../core/rng";
import type { BiomeId } from "../content/biomes";
import type { Conditions } from "./conditions";
import { walkCost, type Size } from "./navigation";
import type { Settlement } from "./settlement";
import { tileCenter, type Tile } from "./tiles";
import { Walker } from "./walker";

interface Species {
    speed: number;
    size: Size;
}

const SPECIES: Record<string, Species> = {
    deer: { speed: 22, size: "small" },
    wolf: { speed: 28, size: "small" },
    boar: { speed: 16, size: "large" },
    sheep: { speed: 9, size: "small" },
    mammoth: { speed: 11, size: "large" },
    hare: { speed: 32, size: "small" },
    chicken: { speed: 12, size: "small" },
};

const BY_BIOME: Partial<Record<BiomeId, string[]>> = {
    forest: ["deer", "boar", "hare", "deer"],
    taiga: ["wolf", "deer", "hare"],
    grassland: ["deer", "hare"],
    savanna: ["deer", "boar"],
    steppe: ["hare"],
    hills: ["hare", "boar"],
    tundra: ["mammoth", "wolf"],
};

/** A hare covers ground while airborne and barely moves while gathering (see its eight frames). */
function hopStride(gait: number): number {
    const frame = Math.floor(gait * 12) % 8;

    return frame >= 2 && frame <= 5 ? 1.8 : 0.2;
}

export class Creature {
    readonly walker: Walker;
    private rest: number;

    constructor(
        readonly species: string,
        private home: Tile,
        private roam: number,
        readonly phase: number,
        private rng: Rng,
    ) {
        const { speed, size } = SPECIES[species]!;

        this.walker = new Walker(tileCenter(home.tx, home.ty), speed, size);
        this.walker.gait = phase;

        if (species === "hare") {
            this.walker.stride = hopStride;
        }

        this.rest = rng.range(0, 4);
    }

    /** Asleep for the night, or sitting out a storm. */
    resting = false;

    update(settlement: Settlement, conditions: Conditions, delta: number) {
        const hunter = this.species === "wolf";

        this.walker.footing = conditions;
        this.resting = conditions.storm || (conditions.night && !hunter);

        if (this.resting) {
            this.walker.stop();

            return;
        }

        this.walker.update(settlement, delta);

        if (this.walker.moving) {
            return;
        }

        this.rest -= delta;

        if (this.rest > 0) {
            return;
        }

        // After dark wolves range much further and waste less time.
        const prowling = hunter && conditions.night;
        const reach = prowling ? this.roam * 3 : this.roam;
        const target = {
            tx: this.home.tx + this.rng.int(-reach, reach),
            ty: this.home.ty + this.rng.int(-reach, reach),
        };

        // A short search: animals give up rather than take long detours.
        const found = this.walker.goTo(settlement, target, prowling ? 500 : 160);

        this.rest = found && !prowling ? this.rng.range(2, 6) : this.rng.range(0.4, 1.2);
    }
}

export function spawnCreatures(settlement: Settlement, center: Tile, rng: Rng): Creature[] {
    const creatures: Creature[] = [];

    const add = (species: string, home: Tile, roam: number) => {
        if (walkCost(settlement, SPECIES[species]!.size)(home.tx, home.ty) === Infinity) {
            return;
        }

        creatures.push(new Creature(species, home, roam, rng.range(0, 8), rng));
    };

    // Livestock near the village.
    for (let i = 0; i < 5; i++) {
        add("chicken", { tx: center.tx - 10 + i, ty: center.ty + 7 + (i % 2) }, 2);
        add("sheep", { tx: center.tx - 15 + i, ty: center.ty + 5 + (i % 3) }, 3);
    }

    for (let attempt = 0; attempt < 1200 && creatures.length < 36; attempt++) {
        const home = { tx: center.tx + rng.int(-42, 42), ty: center.ty + rng.int(-28, 28) };

        if (Math.hypot((home.tx - center.tx) / 18, (home.ty - center.ty) / 12) < 1) {
            continue;
        }

        const options = BY_BIOME[settlement.terrain.gen.biomeAt(home.tx, home.ty)];

        if (options) {
            add(rng.pick(options), home, 5);
        }
    }

    return creatures;
}
