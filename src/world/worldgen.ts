import { hashSeed } from "../core/rng";
import type { BiomeId } from "../content/biomes";
import { createNoise2D, fbm, ridged, type Noise2D } from "./noise";
import { clamp, clamp01, lerp, smoothstep } from "./math";
import { waterAt, type Water } from "./water";

export const TILE = 16;
export const CHUNK = 32;

export const SEA_LEVEL = 0;
export const BEACH_LEVEL = 0.035;
export const HILL_LEVEL = 0.4;
export const MOUNTAIN_LEVEL = 0.62;
export const LAKE_LEVEL = 0.56;

/** Water colder than this is frozen solid all year. */
export const ICE_TEMPERATURE = 0.12;

/** Passes only cut ground above this height, and their floors rise at most this much further. */
const PASS_FLOOR = 0.47;
const PASS_RISE = 0.04;

/** How far below sea level a river channel reaches before it is gone. */
const RIVER_MOUTH = -0.1;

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
    private pass: Noise2D;
    private water: Water = { shore: 0, depth: 0 };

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
        this.pass = stream(0xe00e);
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

        // Passes: winding low valleys that cut through whatever is high enough to block the way.
        if (elevation > PASS_FLOOR) {
            const course = Math.abs(fbm(this.pass, x / 90, y / 90, 2, 0.3));
            const depth = 1 - smoothstep(0.014, 0.065, course);

            // The valley floor levels off gradually: a sharp bend would show as a lit crease.
            const floor = PASS_FLOOR + PASS_RISE * (1 - Math.exp(-(elevation - PASS_FLOOR) / PASS_RISE));

            elevation = lerp(elevation, floor, depth);
        }

        out.elevation = elevation;

        const climate = fbm(this.temperature, x / 380, y / 380, 3);

        out.temperature = clamp01(0.56 + climate - Math.max(0, elevation - 0.2) * 0.35);

        const humidity = fbm(this.moisture, x / 170, y / 170, 3);

        // Low ground is damper. The extra fades in, or a line would show where it starts.
        const damp = 0.08 * (1 - smoothstep(0.06, 0.18, elevation));

        out.moisture = clamp01(0.5 + humidity * 0.8 + damp);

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
        if (elevation < RIVER_MOUTH || elevation > 0.5) {
            return 0;
        }

        // Rivers thin out towards their springs, and fade into the sea past the mouth.
        const taper = (1 - smoothstep(0.32, 0.5, elevation)) * smoothstep(RIVER_MOUTH, SEA_LEVEL, elevation);
        const downstream = 1 - clamp(elevation, 0, 0.5) / 0.5;

        return (0.012 + 0.022 * downstream) * (0.55 + moisture * 0.9) * taper;
    }

    classify(fields: Fields): BiomeId {
        const { elevation, temperature, moisture } = fields;

        if (waterAt(this, fields, this.water)) {
            if (temperature < ICE_TEMPERATURE) {
                return "ice";
            }

            if (elevation < SEA_LEVEL) {
                if (elevation < -0.28) {
                    return "deepOcean";
                }

                return elevation < -0.07 ? "ocean" : "shallows";
            }

            return Math.abs(fields.river) < this.riverWidth(elevation, moisture) ? "river" : "lake";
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
