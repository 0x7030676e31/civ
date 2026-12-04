import { hashSeed } from "../core/rng";
import type { BiomeId } from "../content/biomes";
import { createNoise2D, fbm, ridged, type Noise2D } from "./noise";
import { clamp01, smoothstep } from "./math";

export const TILE = 16;
export const CHUNK = 32;

export const SEA_LEVEL = 0;
export const BEACH_LEVEL = 0.035;
export const HILL_LEVEL = 0.4;
export const MOUNTAIN_LEVEL = 0.62;
export const LAKE_LEVEL = 0.56;

/** Temperature thresholds between the frozen, cold, temperate and hot climates. */
export const CLIMATE = { frozen: 0.14, cold: 0.32, temperate: 0.64 };

export interface Fields {
    /** Below 0 is water, above 0.62 is mountain, peaks reach about 1.5. */
    elevation: number;
    /** 0 (frozen) to 1 (scorching). */
    temperature: number;
    /** 0 (arid) to 1 (drenched). */
    moisture: number;
    /** Signed river field: a river runs wherever it is close to zero. */
    river: number;
    /** Lake basins form where this exceeds LAKE_LEVEL. */
    lake: number;
    /** Rare features such as volcanic ground. */
    rare: number;
    /** Clumping of trees: positive in woods, negative in clearings. */
    grove: number;
}

export const FIELD_NAMES = [
    "elevation",
    "temperature",
    "moisture",
    "river",
    "lake",
    "rare",
    "grove",
] as const;

/**
 * Every field is a pure function of the seed and a position in tile units, so any
 * part of the infinite world can be generated independently and identically.
 */
export class WorldGen {
    readonly seed: number;

    private continent: Noise2D;
    private detail: Noise2D;
    private range: Noise2D;
    private peaks: Noise2D;
    private temperature: Noise2D;
    private moisture: Noise2D;
    private river: Noise2D;
    private warp: Noise2D;
    private lake: Noise2D;
    private rare: Noise2D;
    private grove: Noise2D;

    constructor(seed: string | number) {
        this.seed = typeof seed === "number" ? seed >>> 0 : hashSeed(seed);

        const stream = (salt: number) => createNoise2D(this.seed ^ salt);

        this.continent = stream(0x1001);
        this.detail = stream(0x2002);
        this.range = stream(0x3003);
        this.peaks = stream(0x3333);
        this.temperature = stream(0x4004);
        this.moisture = stream(0x5005);
        this.river = stream(0x6006);
        this.warp = stream(0x7007);
        this.lake = stream(0x8008);
        this.rare = stream(0x9009);
        this.grove = stream(0xc00c);
    }

    fields(x: number, y: number, out: Fields = {} as Fields): Fields {
        const continent = fbm(this.continent, x / 260, y / 260, 4);
        const detail = fbm(this.detail, x / 60, y / 60, 3, 0.45);
        const land = smoothstep(-0.05, 0.22, continent);

        let elevation = continent * 0.75 + detail * 0.2 + 0.1;

        // Mountain ranges are long belts, filled with sharp ridged peaks.
        const belt = smoothstep(0.68, 0.9, ridged(this.range, x / 150, y / 150, 2)) * land;

        if (belt > 0) {
            const peaks = ridged(this.peaks, x / 26, y / 26, 3);

            elevation += belt * (0.22 + peaks * peaks * 0.95);
        }

        out.elevation = elevation;

        const climate = fbm(this.temperature, x / 380, y / 380, 3);

        out.temperature = clamp01(0.56 + climate - Math.max(0, elevation - 0.2) * 0.35);

        const humidity = fbm(this.moisture, x / 170, y / 170, 3);

        out.moisture = clamp01(0.5 + humidity * 0.8 + (elevation < 0.12 ? 0.08 : 0));

        // Rivers meander along the zero crossings of a domain-warped noise field.
        const warpedX = x + fbm(this.warp, x / 45, y / 45, 2) * 18;
        const warpedY = y + fbm(this.warp, y / 45 + 91, x / 45 + 37, 2) * 18;

        out.river = fbm(this.river, warpedX / 150, warpedY / 150, 2, 0.35);
        out.lake = fbm(this.lake, x / 50, y / 50, 3, 0.4);
        out.rare = this.rare(x / 90, y / 90);
        out.grove = fbm(this.grove, x / 17, y / 17, 3, 0.5);

        return out;
    }

    /** Half-width of a river in field units. Rivers widen downstream and in wet land. */
    riverWidth(elevation: number, moisture: number): number {
        if (elevation < SEA_LEVEL || elevation > 0.5) {
            return 0;
        }

        const taper = 1 - smoothstep(0.32, 0.5, elevation);

        return (0.012 + 0.022 * (1 - elevation / 0.5)) * (0.55 + moisture * 0.9) * taper;
    }

    classify(fields: Fields): BiomeId {
        const { elevation, temperature, moisture } = fields;
        const frozen = temperature < CLIMATE.frozen;

        if (elevation < SEA_LEVEL) {
            if (temperature < 0.1) {
                return "glacier";
            }

            if (elevation < -0.28) {
                return "deepOcean";
            }

            return elevation < -0.07 ? "ocean" : "shallows";
        }

        if (Math.abs(fields.river) < this.riverWidth(elevation, moisture)) {
            return frozen ? "glacier" : "river";
        }

        if (fields.lake > LAKE_LEVEL && elevation < 0.34) {
            return frozen ? "glacier" : "lake";
        }

        if (elevation < BEACH_LEVEL) {
            if (temperature < 0.2) {
                return "tundra";
            }

            return moisture > 0.78 && temperature > 0.35 ? "swamp" : "beach";
        }

        if (elevation > MOUNTAIN_LEVEL) {
            return "mountain";
        }

        if (fields.rare > 0.72 && temperature > 0.55 && elevation > 0.3) {
            return "volcanic";
        }

        if (elevation > HILL_LEVEL) {
            return temperature < 0.2 ? "tundra" : "hills";
        }

        return this.climateBiome(temperature, moisture);
    }

    private climateBiome(temperature: number, moisture: number): BiomeId {
        if (temperature < CLIMATE.frozen) {
            return moisture > 0.55 ? "glacier" : "tundra";
        }

        if (temperature < CLIMATE.cold) {
            return moisture < 0.38 ? "tundra" : "taiga";
        }

        if (temperature < CLIMATE.temperate) {
            if (moisture < 0.3) {
                return "steppe";
            }

            if (moisture < 0.52) {
                return "grassland";
            }

            return moisture < 0.8 ? "forest" : "swamp";
        }

        if (moisture < 0.32) {
            return "desert";
        }

        if (moisture < 0.55) {
            return "savanna";
        }

        return moisture > 0.85 ? "swamp" : "jungle";
    }

    biomeAt(tileX: number, tileY: number): BiomeId {
        return this.classify(this.fields(tileX + 0.5, tileY + 0.5));
    }
}
