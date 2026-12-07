import type { Rng } from "../core/rng";
import { smooth } from "../world/math";
import { TILE } from "../world/worldgen";
import type { Disturbance } from "./fish";
import type { TerrainMap } from "./terrainMap";
import { tileCenter, type Tile } from "./tiles";

export type SeaKind = "whale" | "shark";

/** How long a whale spends surfacing and blowing, and how far apart its dives are. */
export const BREACH_SECONDS = 3;
const SPEED: Record<SeaKind, number> = { whale: 9, shark: 13 };

/** Sharks that come this close to a fisher's spot keep the fishers off the water. */
export const SHARK_ALARM = 12;

/**
 * The big creatures of open water: whales, which come up to blow now and then and are only a sight, and
 * sharks, which cruise with a fin above the water and keep fishers away from where they are.
 */
export class SeaBeast {
    x: number;
    y: number;
    /** 0 to 1 while surfacing, otherwise null. */
    surfacing: number | null = null;
    readonly disturbances: Disturbance[] = [];
    /** How far it has swum in all, in pixels: its body flexes with it. */
    travelled = 0;
    /** Whether a shark has its fin up: it comes and goes. */
    finned = true;

    private heading: number;
    private turn = 0;
    private until: number;
    private fin: number;

    constructor(
        readonly kind: SeaKind,
        home: Tile,
        readonly phase: number,
        private rng: Rng,
    ) {
        const { x, y } = tileCenter(home.tx, home.ty);

        this.x = x;
        this.y = y;
        this.heading = rng.range(0, Math.PI * 2);
        this.until = rng.range(8, 40);
        this.fin = rng.range(3, 12);
    }

    get velocity() {
        return { x: Math.cos(this.heading), y: Math.sin(this.heading) };
    }

    update(terrain: TerrainMap, delta: number) {
        for (const disturbance of this.disturbances) {
            disturbance.age += delta;
        }

        while (this.disturbances.length && this.disturbances[0]!.age > 1.4) {
            this.disturbances.shift();
        }

        if (this.kind === "whale") {
            if (this.surfacing !== null) {
                this.surfacing += delta / BREACH_SECONDS;

                if (this.surfacing >= 1) {
                    this.surfacing = null;
                    this.disturbances.push({ x: this.x, y: this.y, age: 0 });
                }
            } else {
                this.until -= delta;

                if (this.until <= 0) {
                    this.until = this.rng.range(25, 70);
                    this.surfacing = 0;
                    this.disturbances.push({ x: this.x, y: this.y, age: 0 });
                }
            }
        } else {
            this.fin -= delta;

            if (this.fin <= 0) {
                this.finned = !this.finned;
                this.fin = this.finned ? this.rng.range(6, 16) : this.rng.range(3, 9);
            }
        }

        this.swim(terrain, delta);
    }

    private swim(terrain: TerrainMap, delta: number) {
        if (this.rng.chance(delta * 0.5)) {
            this.turn = this.rng.range(-0.8, 0.8);
        }

        this.turn = smooth(this.turn, 0, 0.7, delta);
        this.heading += this.turn * delta;

        const { x, y } = this.velocity;
        const look = this.kind === "whale" ? 40 : 24;

        // Swing away from the shore well before reaching it.
        if (!terrain.isOpenWater(this.x + x * look, this.y + y * look)) {
            this.heading += (this.turn >= 0 ? 2.4 : -2.4) * delta;
        }

        const speed = SPEED[this.kind] * (this.surfacing !== null ? 0.4 : 1);
        const nextX = this.x + x * speed * delta;
        const nextY = this.y + y * speed * delta;

        if (terrain.isOpenWater(nextX, nextY)) {
            this.travelled += speed * delta;
            this.x = nextX;
            this.y = nextY;
        } else {
            this.heading += 2.4 * delta;
        }
    }
}

/** Whales and sharks in the big water about the camp, if there is any. */
export function spawnSeaBeasts(terrain: TerrainMap, center: Tile, rng: Rng): SeaBeast[] {
    const beasts: SeaBeast[] = [];
    const wanted: SeaKind[] = ["whale", "whale", "shark", "shark", "shark"];

    for (let attempt = 0; attempt < 3000 && beasts.length < wanted.length; attempt++) {
        const home = { tx: center.tx + rng.int(-80, 80), ty: center.ty + rng.int(-55, 55) };
        const { x, y } = tileCenter(home.tx, home.ty);
        const wide = [-5, 0, 5].every((dx) =>
            [-5, 0, 5].every((dy) => terrain.isOpenWater(x + dx * TILE, y + dy * TILE)),
        );

        if (wide) {
            beasts.push(new SeaBeast(wanted[beasts.length]!, home, rng.range(0, 8), rng));
        }
    }

    return beasts;
}
