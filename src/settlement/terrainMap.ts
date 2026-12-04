import { isSteep, LEVEL_GROUND } from "../world/land";
import { plantingAt, SPOT_HEIGHT, SPOT_WIDTH, type Clearing, type Planting } from "../world/vegetation";
import { waterAt, type Water } from "../world/water";
import { ICE_TEMPERATURE, TILE, type Fields, type WorldGen } from "../world/worldgen";

export interface TileTerrain {
    water: boolean;
    /** Frozen water. */
    ice: boolean;
    steep: boolean;
    /** Flat enough to build on. */
    level: boolean;
    temperature: number;
    /** Plants whose foot is on this tile, as the world grew them. */
    plants: Planting[];
}

/** Corners and centre of a tile, in tile units. */
const PROBES = [
    [0.5, 0.5],
    [0.2, 0.2],
    [0.8, 0.2],
    [0.2, 0.8],
    [0.8, 0.8],
] as const;

/** What the untouched world looks like, tile by tile, computed on demand and remembered. */
export class TerrainMap {
    private tiles = new Map<string, TileTerrain>();
    private fields = {} as Fields;
    private water: Water = { shore: 0, depth: 0 };

    constructor(
        readonly gen: WorldGen,
        /** Areas that were never overgrown, such as the founding site. */
        readonly clearings: Clearing[] = [],
    ) {}

    at(tx: number, ty: number): TileTerrain {
        const key = `${tx},${ty}`;
        let tile = this.tiles.get(key);

        if (!tile) {
            tile = this.survey(tx, ty);
            this.tiles.set(key, tile);
        }

        return tile;
    }

    /**
     * Whether a world pixel is liquid water well clear of the shore. Tiles are too
     * coarse for this: a shoreline tile counts as water but is partly beach.
     */
    isOpenWater(x: number, y: number): boolean {
        const fields = this.gen.fields(x / TILE, y / TILE, this.fields);

        return (
            fields.temperature >= ICE_TEMPERATURE &&
            waterAt(this.gen, fields, this.water) &&
            this.water.shore > 1
        );
    }

    private survey(tx: number, ty: number): TileTerrain {
        const water = PROBES.some(([dx, dy]) => {
            this.gen.fields(tx + dx, ty + dy, this.fields);

            return waterAt(this.gen, this.fields, this.water);
        });

        const { elevation, temperature } = this.gen.fields(tx + 0.5, ty + 0.5, this.fields);

        return {
            water,
            ice: water && temperature < ICE_TEMPERATURE,
            steep: !water && isSteep(this.gen, tx + 0.5, ty + 0.5, elevation),
            level: !water && elevation <= LEVEL_GROUND,
            temperature,
            plants: this.plantsOn(tx, ty),
        };
    }

    private plantsOn(tx: number, ty: number): Planting[] {
        const plants: Planting[] = [];
        const left = tx * TILE;
        const top = ty * TILE;

        // Spots wander a few pixels from their grid position, hence the extra ring.
        for (let row = Math.floor(top / SPOT_HEIGHT) - 1; row * SPOT_HEIGHT <= top + TILE + 10; row++) {
            for (
                let column = Math.floor(left / SPOT_WIDTH) - 2;
                column * SPOT_WIDTH <= left + TILE + 14;
                column++
            ) {
                const planting = plantingAt(this.gen, column, row, this.clearings, this.fields);

                if (
                    planting &&
                    planting.x >= left &&
                    planting.x < left + TILE &&
                    planting.y >= top &&
                    planting.y < top + TILE
                ) {
                    plants.push(planting);
                }
            }
        }

        return plants;
    }
}
