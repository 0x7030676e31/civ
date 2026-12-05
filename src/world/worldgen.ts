import { hashSeed } from "../core/rng";
import type { BiomeId } from "../content/biomes";
import { createNoise2D, fbm, ridged, type Noise2D } from "./noise";
import { Lakes, SHORE_REACH, type LakeSample } from "./lakes";
import { clamp01, lerp, smoothstep } from "./math";
import { waterAt, type Water } from "./water";

export const TILE = 16;
export const CHUNK = 32;

export const SEA_LEVEL = 0;
export const BEACH_LEVEL = 0.035;
export const HILL_LEVEL = 0.4;
export const MOUNTAIN_LEVEL = 0.62;

/** The lowest that a lake carves the land. */
const INLAND_FLOOR = 0.068;

/** Water colder than this is frozen solid all year. */
export const ICE_TEMPERATURE = 0.12;

/** The seed of the bare, level meadow in which the buildings are put on show. */
export const SHOWCASE_SEED = "civ:every-building";

/** Temperature thresholds between the frozen, cold, temperate and hot climates. */
export const CLIMATE = { frozen: 0.14, cold: 0.32, temperate: 0.64 };

export interface Fields {
    /** Below 0 is sea, above 0.62 is mountain, peaks reach about 1.5. */
    elevation: number;
    /** 0 (frozen) to 1 (scorching). */
    temperature: number;
    /** 0 (arid) to 1 (drenched). */
    moisture: number;
    /** Tiles inside the edge of a lake; negative on dry land. */
    lake: number;
    /** Rare features such as volcanic ground. */
    rare: number;
    /** Clumping of trees: positive in woods, negative in clearings. */
    grove: number;
}

export const FIELD_NAMES = ["elevation", "temperature", "moisture", "lake", "rare", "grove"] as const;

/**
 * Every field is a pure function of the seed and a position in tile units, so any
 * part of the infinite world can be generated independently and identically.
 */
export class WorldGen {
    readonly seed: number;
    /** Level meadow without end, with nothing growing on it. */
    readonly flat: boolean;

    private continent: Noise2D;
    private detail: Noise2D;
    private range: Noise2D;
    private peaks: Noise2D;
    private saddle: Noise2D;
    private temperature: Noise2D;
    private moisture: Noise2D;
    private rare: Noise2D;
    private grove: Noise2D;
    private lakes: Lakes;
    private lakeSample: LakeSample = { inside: 0, level: 0 };
    private water: Water = { shore: 0, depth: 0 };

    constructor(seed: string | number) {
        this.seed = typeof seed === "number" ? seed >>> 0 : hashSeed(seed);
        this.flat = seed === SHOWCASE_SEED;

        const stream = (salt: number) => createNoise2D(this.seed ^ salt);

        this.continent = stream(0x1001);
        this.detail = stream(0x2002);
        this.range = stream(0x3003);
        this.peaks = stream(0x3333);
        this.saddle = stream(0xe00e);
        this.temperature = stream(0x4004);
        this.moisture = stream(0x5005);
        this.rare = stream(0x9009);
        this.grove = stream(0xc00c);
        this.lakes = new Lakes(this.seed, {
            height: (x, y) => this.landBase(x, y).elevation,
            humidity: (x, y) => this.humidity(x, y),
            shore: stream(0x8008),
        });
    }

    private landBase(x: number, y: number) {
        const continent = fbm(this.continent, x / 260, y / 260, 4);
        const detail = fbm(this.detail, x / 60, y / 60, 3, 0.45);

        const rough = continent * 0.75 + detail * 0.2 + 0.1;
        // Well inland, hollows level off above beach height, so that no stray puddles or sand appear.
        const inland = smoothstep(-0.12, 0.03, continent);
        // A maximum with a rounded join: a sharp one would show as a lit crease.
        const levelled = (rough + INLAND_FLOOR + Math.hypot(rough - INLAND_FLOOR, 0.02)) / 2;

        return { continent, detail, elevation: lerp(rough, levelled, inland) };
    }

    /** How strongly a mountain range runs through here, and how tall it stands. */
    private mountainBelt(x: number, y: number, continent: number): number {
        const land = smoothstep(-0.05, 0.22, continent);
        const belt = smoothstep(0.68, 0.9, ridged(this.range, x / 150, y / 150, 2)) * land;

        if (belt <= 0) {
            return 0;
        }

        // Ranges sag into broad low saddles every so often: these are the passes.
        const stature = 0.08 + 0.92 * smoothstep(-0.42, 0.12, this.saddle(x / 46, y / 46));

        return belt * stature;
    }

    private humidity(x: number, y: number): number {
        return clamp01(0.5 + fbm(this.moisture, x / 170, y / 170, 3) * 0.8);
    }

    fields(x: number, y: number, out: Fields = {} as Fields): Fields {
        if (this.flat) {
            return Object.assign(out, {
                elevation: 0.15,
                temperature: 0.55,
                moisture: 0.45,
                lake: -100,
                rare: 0,
                grove: -1,
            });
        }

        const base = this.landBase(x, y);
        const belt = this.mountainBelt(x, y, base.continent);
        let elevation = base.elevation;

        // Mountain ranges are long belts, filled with sharp ridged peaks.
        if (belt > 0) {
            const peaks = ridged(this.peaks, x / 26, y / 26, 3);

            elevation += belt * (0.22 + peaks * peaks * 0.95);
        }

        const lake = this.lakes.sample(x, y, this.lakeSample);

        // Lakes carve the land around them down to their own level.
        if (elevation > 0 && lake.inside > -SHORE_REACH) {
            const pull = smoothstep(-SHORE_REACH, -0.3, lake.inside);
            // Inland shores stop short of beach height: sand belongs to the sea.
            const floor = Math.max(lake.level + 0.005, INLAND_FLOOR);

            elevation = lerp(elevation, Math.min(elevation, floor), pull);
        }

        out.elevation = elevation;
        out.lake = lake.inside;

        const climate = fbm(this.temperature, x / 380, y / 380, 3);

        // A little local weather, so that climate borders wander instead of running straight.
        const ragged = fbm(this.detail, x / 21 + 50, y / 21, 2) * 0.022;

        out.temperature = clamp01(0.56 + climate + ragged - Math.max(0, elevation - 0.2) * 0.35);

        // Low ground and lake shores are damper. The extra fades in, or a line would show where it starts.
        const damp =
            0.08 * (1 - smoothstep(0.06, 0.18, elevation)) + 0.05 * smoothstep(-SHORE_REACH, 0, lake.inside);

        out.moisture = clamp01(this.humidity(x, y) + damp);
        out.rare = this.rare(x / 90, y / 90);
        out.grove = fbm(this.grove, x / 17, y / 17, 3, 0.5);

        return out;
    }

    classify(fields: Fields): BiomeId {
        const { elevation, temperature, moisture } = fields;

        if (waterAt(fields, this.water)) {
            if (temperature < ICE_TEMPERATURE) {
                return "ice";
            }

            if (elevation < SEA_LEVEL) {
                if (elevation < -0.28) {
                    return "deepOcean";
                }

                return elevation < -0.07 ? "ocean" : "shallows";
            }

            return "lake";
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
