import type { Rng } from "../core/rng";
import type { Season } from "../content/palette";
import { smooth } from "../world/math";
import { TILE } from "../world/worldgen";
import type { TerrainMap } from "./terrainMap";
import { tileCenter, tileOf, type Tile } from "./tiles";

const LEAP_SECONDS = 0.9;
const LEAP_LENGTH = 24;

export const LEAP_HEIGHT = 15;
export const SPLASH_SECONDS = 0.45;
export const RIPPLE_SECONDS = 1.1;

export interface Disturbance {
    x: number;
    y: number;
    age: number;
}

/** Frozen water: fish stay out of sight under it. */
export function isFrozen(terrain: TerrainMap, x: number, y: number, season: Season): boolean {
    const { tx, ty } = tileOf(x, y);
    const tile = terrain.at(tx, ty);

    return tile.ice || (season === "winter" && tile.temperature < 0.35);
}

/**
 * A fish cruises under the surface as a shadow, and now and then leaps clear of
 * the water, leaving a splash and spreading rings where it goes out and in.
 */
export class Fish {
    x: number;
    y: number;
    /** 0 to 1 while leaping, otherwise null. */
    leap: number | null = null;
    readonly disturbances: Disturbance[] = [];

    private heading: number;
    private turn = 0;
    private untilLeap: number;
    private direction = 1;

    constructor(
        home: Tile,
        readonly phase: number,
        private rng: Rng,
    ) {
        const { x, y } = tileCenter(home.tx, home.ty);

        this.x = x;
        this.y = y;
        this.heading = rng.range(0, Math.PI * 2);
        this.untilLeap = rng.range(5, 40);
    }

    get velocity() {
        return { x: Math.cos(this.heading), y: Math.sin(this.heading) };
    }

    get leapDirection() {
        return this.direction;
    }

    /** `eagerness` scales how soon the next leap comes; at 0 the fish stays down. */
    update(terrain: TerrainMap, eagerness: number, mayLeap: boolean, delta: number) {
        for (const disturbance of this.disturbances) {
            disturbance.age += delta;
        }

        while (this.disturbances.length && this.disturbances[0]!.age > RIPPLE_SECONDS) {
            this.disturbances.shift();
        }

        if (this.leap !== null) {
            this.leap += delta / LEAP_SECONDS;
            this.x += this.direction * (LEAP_LENGTH / LEAP_SECONDS) * delta;

            if (this.leap >= 1) {
                this.leap = null;
                this.disturbances.push({ x: this.x, y: this.y, age: 0 });
            }

            return;
        }

        this.swim(terrain, delta);
        this.untilLeap -= delta * eagerness;

        if (this.untilLeap <= 0 && mayLeap) {
            this.tryLeap(terrain);
        }
    }

    private swim(terrain: TerrainMap, delta: number) {
        if (this.rng.chance(delta * 0.8)) {
            this.turn = this.rng.range(-1.4, 1.4);
        }

        this.turn = smooth(this.turn, 0, 0.7, delta);
        this.heading += this.turn * delta;

        const { x, y } = this.velocity;

        // Look ahead and swing away from the shore before reaching it.
        if (!terrain.isOpenWater(this.x + x * 14, this.y + y * 14)) {
            this.heading += (this.turn >= 0 ? 3.2 : -3.2) * delta;
        }

        const nextX = this.x + x * 9 * delta;
        const nextY = this.y + y * 9 * delta;

        if (terrain.isOpenWater(nextX, nextY)) {
            this.x = nextX;
            this.y = nextY;
        } else {
            this.heading += 3.2 * delta;
        }
    }

    private tryLeap(terrain: TerrainMap) {
        this.direction = Math.cos(this.heading) < 0 ? -1 : 1;
        this.untilLeap = this.rng.range(18, 50);

        // Only leap where there is open water the whole way across.
        const clear = [0.25, 0.5, 0.75, 1, 1.3].every((share) =>
            terrain.isOpenWater(this.x + this.direction * LEAP_LENGTH * share, this.y),
        );

        if (clear) {
            this.leap = 0;
            this.disturbances.push({ x: this.x, y: this.y, age: 0 });
        }
    }
}

export function spawnFish(terrain: TerrainMap, center: Tile, rng: Rng): Fish[] {
    const fish: Fish[] = [];

    for (let attempt = 0; attempt < 2500 && fish.length < 12; attempt++) {
        const home = { tx: center.tx + rng.int(-44, 44), ty: center.ty + rng.int(-30, 30) };
        const { x, y } = tileCenter(home.tx, home.ty);
        const open = [-TILE, 0, TILE].every((offset) => terrain.isOpenWater(x + offset, y));

        if (open) {
            fish.push(new Fish(home, rng.range(0, 8), rng));
        }
    }

    return fish;
}
