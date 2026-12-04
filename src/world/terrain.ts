import { BIOMES } from "../content/biomes";
import { hexToRgb, type Season } from "../content/palette";
import { GROUND, ROCK, WATER, type GroundColors } from "../content/terrain";
import { smoothstep } from "./math";
import { waterAt, type Water } from "./water";
import { BEACH_LEVEL, CLIMATE, ICE_TEMPERATURE, type Fields, type WorldGen } from "./worldgen";

export type Rgb = [number, number, number];

type GroundPalette = Record<keyof GroundColors, Rgb>;

const toPalette = (colors: GroundColors) =>
    Object.fromEntries(Object.entries(colors).map(([key, hex]) => [key, hexToRgb(hex)])) as GroundPalette;

const GROUND_RGB: Record<Season, GroundPalette> = {
    spring: toPalette(GROUND.spring),
    summer: toPalette(GROUND.summer),
    autumn: toPalette(GROUND.autumn),
    winter: toPalette(GROUND.winter),
};

const WATER_RGB = Object.fromEntries(
    Object.entries(WATER).map(([key, hex]) => [key, hexToRgb(hex)]),
) as Record<keyof typeof WATER, Rgb>;

const ROCK_RGB = Object.fromEntries(Object.entries(ROCK).map(([key, hex]) => [key, hexToRgb(hex)])) as Record<
    keyof typeof ROCK,
    Rgb
>;

const FOREST_FLOOR: Rgb = [44, 74, 52];

/** Width of the soft transition between neighbouring climates. */
const BLEND = 0.04;

export function mix(target: Rgb, other: Rgb, amount: number) {
    target[0] += (other[0] - target[0]) * amount;
    target[1] += (other[1] - target[1]) * amount;
    target[2] += (other[2] - target[2]) * amount;
}

/** Blends along moisture through a list of [upper limit, colour] bands. */
function moistureBands(out: Rgb, moisture: number, first: Rgb, rest: [number, Rgb][]) {
    copy(out, first);

    for (const [limit, color] of rest) {
        mix(out, color, smoothstep(limit - BLEND, limit + BLEND, moisture));
    }
}

// Reused per pixel to avoid allocating hundreds of thousands of arrays.
const scratch: Rgb = [0, 0, 0];
const rockScratch: Rgb = [0, 0, 0];
const snowScratch: Rgb = [0, 0, 0];

function copy(target: Rgb, source: Rgb) {
    target[0] = source[0];
    target[1] = source[1];
    target[2] = source[2];
}

/** Base ground colour from the climate, with no hard edges between biomes. */
function climateColor(out: Rgb, temperature: number, moisture: number, ground: GroundPalette) {
    moistureBands(out, moisture, ground.tundra, [[0.55, ground.snow]]);

    const layer = (threshold: number, first: Rgb, rest: [number, Rgb][]) => {
        const amount = smoothstep(threshold - BLEND, threshold + BLEND, temperature);

        if (amount > 0) {
            moistureBands(scratch, moisture, first, rest);
            mix(out, scratch, amount);
        }
    };

    layer(CLIMATE.frozen, ground.tundra, [[0.38, ground.taiga]]);
    layer(CLIMATE.cold, ground.steppe, [
        [0.3, ground.grassland],
        [0.52, ground.forest],
        [0.8, ground.swamp],
    ]);
    layer(CLIMATE.temperate, ground.desert, [
        [0.32, ground.savanna],
        [0.55, ground.jungle],
        [0.85, ground.swamp],
    ]);
}

function waterColor(out: Rgb, water: Water, frozen: number, grain: number) {
    const { depth, shore } = water;

    copy(out, WATER_RGB.shallow);
    mix(out, WATER_RGB.middle, smoothstep(0.05, 0.45, depth));
    mix(out, WATER_RGB.deep, smoothstep(0.4, 0.75, depth));
    mix(out, WATER_RGB.abyss, smoothstep(0.75, 1, depth));

    if (frozen > 0) {
        copy(iceScratch, WATER_RGB.ice);
        mix(iceScratch, WATER_RGB.iceShade, smoothstep(0.1, 0.8, depth) * 0.7);

        // Wind-blown frost lies in soft streaks across the ice.
        mix(iceScratch, WATER_RGB.frost, smoothstep(0.5, 0.95, grain) * 0.45);
        mix(out, iceScratch, frozen);

        // Broken floes pile up where the ice meets open water.
        mix(out, WATER_RGB.frost, (1 - Math.abs(frozen * 2 - 1)) * 0.6);
    }

    if (shore < 1) {
        mix(out, frozen > 0.5 ? WATER_RGB.frost : WATER_RGB.foam, 0.8 * (1 - shore * shore));
    }
}

const iceScratch: Rgb = [0, 0, 0];
const waterScratch: Water = { shore: 0, depth: 0 };

export interface SurfaceSample {
    fields: Fields;
    /** Height difference towards the east and south, used for lighting. */
    slopeX: number;
    slopeY: number;
    /** Gentle large-scale variation, -1 to 1. */
    variation: number;
    /** Fine rock grain, -1 to 1. */
    grain: number;
    /** How strongly this spot belongs to a settlement clearing, 0 to 1. */
    lawn: number;
}

/** The final colour of one terrain pixel. */
export function terrainColor(out: Rgb, gen: WorldGen, sample: SurfaceSample, season: Season) {
    const { fields, slopeX, slopeY, variation, grain } = sample;
    const { elevation, temperature, moisture } = fields;
    const ground = GROUND_RGB[season];
    const biomeId = gen.classify(fields);
    const biome = BIOMES[biomeId];
    const winter = season === "winter";

    if (biome.water && waterAt(fields, waterScratch)) {
        const frozen = Math.max(
            1 - smoothstep(ICE_TEMPERATURE - 0.008, ICE_TEMPERATURE + 0.008, temperature),
            winter && elevation > 0 ? 1 - smoothstep(0.3, 0.4, temperature) : 0,
        );

        waterColor(out, waterScratch, frozen, grain);
        mix(
            out,
            variation > 0 ? WATER_RGB.shallow : WATER_RGB.deep,
            Math.abs(variation) * 0.07 * (1 - frozen),
        );

        return;
    }

    climateColor(out, temperature, moisture, ground);

    // Sunny meadow patches and darker forest floor, both with soft edges.
    // In winter the meadow tone is drifted snow, which has no place in warm country.
    const warmLimit = winter ? 1 - smoothstep(0.4, 0.5, temperature) : 1;

    mix(
        out,
        ground.meadow,
        smoothstep(0.15, 0.5, variation) *
            0.5 *
            smoothstep(0.18, 0.34, temperature) *
            smoothstep(0.24, 0.38, moisture) *
            warmLimit,
    );

    // Darker forest floor. It follows the continuous fields, so it never ends in a hard edge.
    const woodland = smoothstep(0.42, 0.66, moisture) * smoothstep(0.16, 0.34, temperature);
    const shaded = woodland * smoothstep(-0.45, 0.2, fields.grove);

    if (!winter) {
        mix(out, FOREST_FLOOR, shaded * 0.24 * (1 - sample.lawn));
    }

    // Settled ground is tended into an even lawn.
    mix(out, ground.meadow, sample.lawn * 0.35);

    mix(out, ground.hills, smoothstep(0.3, 0.46, elevation) * 0.55 * smoothstep(0.2, 0.32, temperature));

    // Sandy shores and damp river banks.
    if (elevation < BEACH_LEVEL + 0.02) {
        // Marshes and frozen coasts have no sand. Both fade out, so the sand never ends in a line.
        const marsh = smoothstep(0.74, 0.82, moisture) * smoothstep(0.3, 0.38, temperature);
        const sand =
            (1 - smoothstep(BEACH_LEVEL - 0.006, BEACH_LEVEL + 0.02, elevation)) *
            smoothstep(0.17, 0.23, temperature) *
            (1 - marsh);

        mix(out, ground.beach, sand);
    }

    // Damp, silty banks along rivers and lakes.
    mix(out, ground.bank, smoothstep(-0.75, -0.15, fields.flow) * 0.9);

    if (biomeId === "volcanic") {
        mix(out, ground.volcanic, 0.85);

        if (grain > 0.55) {
            mix(out, [226, 124, 64], (grain - 0.55) * 1.4);
        }
    }

    // Rock takes over on high ground and on steep faces, lit from the north-west. Flat uplands stay green.
    const steepness = Math.hypot(slopeX, slopeY);
    const rockiness = Math.max(
        smoothstep(0.575, 0.68, elevation + grain * 0.012),
        smoothstep(0.014, 0.03, steepness) * smoothstep(0.46, 0.55, elevation),
    );
    const light = slopeX * 9 + slopeY * 7 + grain * 0.12 * rockiness;

    if (rockiness > 0) {
        const rock = rockScratch;

        copy(rock, ROCK_RGB.mid);

        mix(rock, ROCK_RGB.light, smoothstep(0.08, 0.2, light));
        mix(rock, ROCK_RGB.highlight, smoothstep(0.42, 0.56, light));
        mix(rock, ROCK_RGB.shadow, smoothstep(0.06, 0.2, -light));

        if (winter) {
            mix(rock, ROCK_RGB.snow, 0.35);
        }

        // Faint rock strata.
        if (Math.floor(elevation * 38 + grain * 1.2) % 4 === 0) {
            mix(rock, ROCK_RGB.shadow, 0.16);
        }

        mix(out, rock, rockiness);
    }

    const snowLine = 0.88 + temperature * 0.42 - (winter ? 0.2 : 0);
    const snow = smoothstep(snowLine - 0.02, snowLine + 0.02, elevation + grain * 0.07 + light * 0.04);

    if (snow > 0) {
        const cap = snowScratch;

        copy(cap, ROCK_RGB.snow);

        mix(cap, ROCK_RGB.snowShadow, smoothstep(0, 0.22, -light));
        mix(out, cap, snow);
    }

    // Gentle shading on ordinary ground.
    const shade = Math.max(-0.12, Math.min(0.12, light * 0.45)) * (1 - rockiness);
    const brightness = 1 + shade + variation * 0.025;

    out[0] *= brightness;
    out[1] *= brightness;
    out[2] *= brightness;
}
