import { hash01 } from "../core/rng";
import { clamp } from "./math";
import type { Noise2D } from "./noise";

/**
 * Lakes on a jittered grid. Some grid points in low, damp country hold one; each
 * is a few overlapping round shapes with a ragged shore, and the land around it
 * is carved down to meet the water.
 *
 * Everything is a pure function of the seed, computed only where it is looked at.
 */

/** Distance between possible lake sites, in tiles. */
const SPACING = 34;

/** Distance beyond the water's edge over which the land is shaped by a lake, in tiles. */
export const SHORE_REACH = 6;

/** Lakes only form on land between these heights: above the beach and below the hills. */
const LOWEST = 0.06;
const HIGHEST = 0.38;

export interface Terrain {
    height(x: number, y: number): number;
    /** From 0 (arid) to 1 (drenched). */
    humidity(x: number, y: number): number;
    /** Shapes the shores. */
    shore: Noise2D;
}

export interface LakeSample {
    /** Tiles inside the water's edge; negative outside, down to -SHORE_REACH. */
    inside: number;
    /** Elevation of the water surface nearby. */
    level: number;
}

interface Circle {
    x: number;
    y: number;
    radius: number;
}

interface Lake {
    circles: Circle[];
    level: number;
}

export class Lakes {
    private sites = new Map<string, Lake | null>();
    private cells = new Map<string, Lake[]>();

    constructor(
        private seed: number,
        private land: Terrain,
    ) {}

    private site(column: number, row: number): Lake | null {
        const key = `${column},${row}`;
        let lake = this.sites.get(key);

        if (lake === undefined) {
            lake = this.form(column, row);
            this.sites.set(key, lake);
        }

        return lake;
    }

    private form(column: number, row: number): Lake | null {
        const roll = (salt: number) => hash01(column, row, this.seed ^ salt);
        const x = (column + 0.25 + roll(0x71) * 0.5) * SPACING;
        const y = (row + 0.25 + roll(0x72) * 0.5) * SPACING;
        const height = this.land.height(x, y);

        // Damp country holds more lakes than dry country.
        if (height < LOWEST || height > HIGHEST || roll(0x73) > this.land.humidity(x, y) * 0.75) {
            return null;
        }

        const radius = 3.6 + roll(0x74) ** 2 * 6;
        const circles: Circle[] = [{ x, y, radius }];

        for (let extra = 0; extra < 2; extra++) {
            const angle = roll(0x75 + extra) * Math.PI * 2;

            circles.push({
                x: x + Math.cos(angle) * radius * 0.85,
                y: y + Math.sin(angle) * radius * 0.55,
                radius: radius * (0.45 + roll(0x77 + extra) * 0.35),
            });
        }

        return { circles, level: height };
    }

    private nearby(column: number, row: number): Lake[] {
        const key = `${column},${row}`;
        let lakes = this.cells.get(key);

        if (!lakes) {
            lakes = [];

            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    const lake = this.site(column + dx, row + dy);

                    if (lake) {
                        lakes.push(lake);
                    }
                }
            }

            this.cells.set(key, lakes);
        }

        return lakes;
    }

    sample(x: number, y: number, out: LakeSample): LakeSample {
        let inside = -SHORE_REACH;
        // Where the shores of two lakes come close, the surface height is blended between them.
        let weights = 0;
        let levels = 0;

        for (const lake of this.nearby(Math.floor(x / SPACING), Math.floor(y / SPACING))) {
            let edge = -Infinity;

            for (const circle of lake.circles) {
                const distance = Math.hypot(x - circle.x, (y - circle.y) * 1.2);
                const shape = circle.radius - distance;
                // The circles melt into one outline.
                const overlap = Math.max(0, 2 - Math.abs(shape - edge)) / 2;

                edge = Math.max(edge, shape) + overlap * overlap * 0.5;
            }

            edge += this.land.shore(x / 8, y / 8) * 1.3 + this.land.shore(x / 3.2 + 40, y / 3.2) * 0.35;

            if (edge > -SHORE_REACH) {
                const weight = Math.exp(edge * 2);

                weights += weight;
                levels += lake.level * weight;
                inside = Math.max(inside, edge);
            }
        }

        out.inside = clamp(inside, -SHORE_REACH, 12);
        out.level = weights ? levels / weights : 0;

        return out;
    }
}
