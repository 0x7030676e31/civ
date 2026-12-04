import { BIOME_INDEX } from "../content/biomes";
import type { Season } from "../content/palette";
import { paintPlant, PLANT_VARIANTS, type PlantKind } from "../render/art/vegetation";
import { buildLookup, gridToRgba } from "../render/pixels";
import { smoothstep } from "./math";
import { FieldSampler } from "./sampler";
import { mix, terrainColor, type Rgb, type SurfaceSample } from "./terrain";
import { isTree, plantingAt, SPOT_HEIGHT, SPOT_WIDTH, type Clearing } from "./vegetation";
import { mountainLift, MAX_LIFT } from "./relief";
import { CHUNK, TILE, type Fields, type WorldGen } from "./worldgen";

export const CHUNK_PX = CHUNK * TILE;

/** Raw output of chunk generation. Only transferable typed arrays, so workers can hand it over. */
export interface ChunkData {
    cx: number;
    cy: number;
    season: Season;
    /** The finished picture of the chunk, CHUNK_PX squared RGBA. */
    rgba: Uint8ClampedArray<ArrayBuffer>;
    /** Where chaos rifts open: 0 to 255, per pixel. */
    rift: Uint8Array<ArrayBuffer>;
    /** Biome index per tile. */
    tiles: Uint8Array<ArrayBuffer>;
}

interface Sprite {
    width: number;
    height: number;
    rgba: Uint8ClampedArray;
}

const plantCache = new Map<string, Sprite>();

function plantSprite(kind: PlantKind, variant: number, season: Season): Sprite {
    const key = `${kind}:${variant % PLANT_VARIANTS}:${season}`;
    let sprite = plantCache.get(key);

    if (!sprite) {
        const { grid, remap } = paintPlant(kind, variant, season);

        sprite = { width: grid.width, height: grid.height, rgba: gridToRgba(grid, buildLookup(remap)) };
        plantCache.set(key, sprite);
    }

    return sprite;
}

/** 1 at the heart of a clearing, fading softly to 0 beyond its edge. */
function lawnAmount(clearings: readonly Clearing[], x: number, y: number): number {
    let amount = 0;

    for (const clearing of clearings) {
        const distance = Math.hypot((x - clearing.x) / clearing.radiusX, (y - clearing.y) / clearing.radiusY);

        amount = Math.max(amount, 1 - smoothstep(0.45, 1.25, distance));
    }

    return amount;
}

const CLIFF: Rgb = [64, 50, 78];

/**
 * Renders the ground as a height field seen from the south: raised land is pushed
 * up the screen, which turns mountain ranges into solid, overlapping structures.
 * `source` records which world row each screen pixel came from, for occlusion.
 */
function renderGround(
    gen: WorldGen,
    sampler: FieldSampler,
    season: Season,
    rgba: Uint8ClampedArray,
    rift: Uint8Array,
    source: Int32Array,
    clearings: readonly Clearing[],
) {
    const color: Rgb = [0, 0, 0];
    const sample: SurfaceSample = {
        fields: {} as Fields,
        slopeX: 0,
        slopeY: 0,
        variation: 0,
        grain: 0,
        lawn: 0,
    };
    const originY = sampler.originY;
    const pixel: Rgb = [0, 0, 0];

    for (let x = 0; x < CHUNK_PX; x++) {
        let filledFrom = CHUNK_PX;

        for (let row = CHUNK_PX - 1 + MAX_LIFT; row >= 0 && filledFrom > 0; row--) {
            const elevation = sampler.elevation(x, row);
            const lift = mountainLift(elevation);
            const screenY = row - lift;

            if (screenY >= filledFrom) {
                continue;
            }

            sampler.read(x, row, sample);
            sample.lawn = lawnAmount(clearings, sampler.originX + x, originY + row);
            terrainColor(color, gen, sample, season);

            const top = Math.max(0, screenY);
            const span = filledFrom - screenY;
            const riftValue = sampler.rift(x, row);

            for (let y = filledFrom - 1; y >= top; y--) {
                const index = y * CHUNK_PX + x;
                pixel[0] = color[0];
                pixel[1] = color[1];
                pixel[2] = color[2];

                // Pixels stretched far below their own row are steep south-facing cliffs.
                if (span > 3) {
                    const depth = (y - screenY) / span;

                    mix(pixel, CLIFF, Math.min(0.4, (span - 3) * 0.045) * (0.45 + depth * 0.55));
                }

                rgba[index * 4] = pixel[0];
                rgba[index * 4 + 1] = pixel[1];
                rgba[index * 4 + 2] = pixel[2];
                rgba[index * 4 + 3] = 255;
                rift[index] = riftValue;
                source[index] = originY + row;
            }

            filledFrom = top;
        }
    }
}

function blitPlant(
    rgba: Uint8ClampedArray,
    source: Int32Array,
    sprite: Sprite,
    left: number,
    top: number,
    footY: number,
) {
    for (let sy = 0; sy < sprite.height; sy++) {
        const y = top + sy;

        if (y < 0 || y >= CHUNK_PX) {
            continue;
        }

        for (let sx = 0; sx < sprite.width; sx++) {
            const x = left + sx;
            const from = (sy * sprite.width + sx) * 4;
            const alpha = sprite.rgba[from + 3]! / 255;
            const index = y * CHUNK_PX + x;

            // Skip pixels hidden behind terrain that lies further south than the plant.
            if (x < 0 || x >= CHUNK_PX || alpha === 0 || source[index]! > footY + 8) {
                continue;
            }

            for (let channel = 0; channel < 3; channel++) {
                const to = index * 4 + channel;

                rgba[to] = rgba[to]! + (sprite.rgba[from + channel]! - rgba[to]!) * alpha;
            }
        }
    }
}

function renderPlants(
    gen: WorldGen,
    cx: number,
    cy: number,
    season: Season,
    clearings: readonly Clearing[],
    rgba: Uint8ClampedArray,
    source: Int32Array,
) {
    const originX = cx * CHUNK_PX;
    const originY = cy * CHUNK_PX;
    const marginX = 24;
    const marginBelow = 44 + MAX_LIFT;
    const fields = {} as Fields;

    const firstRow = Math.floor(originY / SPOT_HEIGHT) - 1;
    const lastRow = Math.ceil((originY + CHUNK_PX + marginBelow) / SPOT_HEIGHT);
    const firstColumn = Math.floor((originX - marginX) / SPOT_WIDTH) - 1;
    const lastColumn = Math.ceil((originX + CHUNK_PX + marginX) / SPOT_WIDTH);

    // Rows run north to south, so nearer plants naturally cover farther ones.
    for (let row = firstRow; row <= lastRow; row++) {
        for (let column = firstColumn; column <= lastColumn; column++) {
            const planting = plantingAt(gen, column, row, clearings, fields);

            if (!planting) {
                continue;
            }

            const sprite = plantSprite(planting.kind, planting.variant, season);
            const lift = mountainLift(fields.elevation);
            const left = planting.x - (sprite.width >> 1) - originX;
            const top = planting.y - lift - sprite.height + (isTree(planting.kind) ? 4 : 2) - originY;

            blitPlant(rgba, source, sprite, left, top, planting.y);
        }
    }
}

export function generateChunk(
    gen: WorldGen,
    cx: number,
    cy: number,
    season: Season,
    clearings: readonly Clearing[] = [],
): ChunkData {
    const pixelCount = CHUNK_PX * CHUNK_PX;
    const rgba = new Uint8ClampedArray(pixelCount * 4);
    const rift = new Uint8Array(pixelCount);
    const tiles = new Uint8Array(CHUNK * CHUNK);
    const source = new Int32Array(pixelCount);
    const sampler = new FieldSampler(gen, cx * CHUNK_PX, cy * CHUNK_PX, CHUNK_PX, CHUNK_PX + MAX_LIFT);

    renderGround(gen, sampler, season, rgba, rift, source, clearings);
    renderPlants(gen, cx, cy, season, clearings, rgba, source);

    for (let y = 0; y < CHUNK; y++) {
        for (let x = 0; x < CHUNK; x++) {
            tiles[y * CHUNK + x] = BIOME_INDEX[gen.biomeAt(cx * CHUNK + x, cy * CHUNK + y)];
        }
    }

    return { cx, cy, season, rgba, rift, tiles };
}
