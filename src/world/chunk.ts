import { hash3 } from "../core/rng";
import type { Season } from "../content/palette";
import type { PlantKind } from "../render/art/vegetation";
import { smoothstep } from "./math";
import { FieldSampler } from "./sampler";
import { mix, terrainColor, type Rgb, type SurfaceSample } from "./terrain";
import { plantingAt, SPOT_HEIGHT, SPOT_WIDTH, type Clearing } from "./vegetation";
import { mountainLift, MAX_LIFT } from "./relief";
import { waterAt, type Water } from "./water";
import { CHUNK, TILE, type Fields, type WorldGen } from "./worldgen";

export const CHUNK_PX = CHUNK * TILE;

/** A plant standing on a chunk, drawn on the main thread so that it can be cleared. */
export interface PlacedPlant {
    kind: PlantKind;
    variant: number;
    /** Foot position in world pixels. */
    x: number;
    y: number;
    /** How far the ground under it is pushed up the screen. */
    lift: number;
}

/** Raw output of chunk generation: plain data, so workers can hand it over. */
export interface ChunkData {
    cx: number;
    cy: number;
    season: Season;
    /** The bare ground, CHUNK_PX squared RGBA. */
    rgba: Uint8ClampedArray<ArrayBuffer>;
    /** Where chaos rifts open: 0 to 255, per pixel. */
    rift: Uint8Array<ArrayBuffer>;
    /** Per pixel: the world row it shows is this many pixels south of where it is drawn. */
    lift: Uint8Array<ArrayBuffer>;
    /** The plants rooted in this chunk, north to south. */
    plants: PlacedPlant[];
    /** Open water that can sparkle: x and y pairs in chunk pixels. */
    glints: Uint16Array<ArrayBuffer>;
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
 * `lifts` records how far each screen pixel was raised, for roads and occlusion.
 */
function renderGround(
    gen: WorldGen,
    sampler: FieldSampler,
    season: Season,
    rgba: Uint8ClampedArray,
    rift: Uint8Array,
    lifts: Uint8Array,
    clearings: readonly Clearing[],
    glints: number[],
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
    const water: Water = { shore: 0, depth: 0 };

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

            // A scattered few open water pixels are noted down as places for sunlight to glint.
            if (
                screenY >= 0 &&
                hash3(sampler.originX + x, originY + row, gen.seed) % 640 === 0 &&
                sample.fields.temperature > 0.2 &&
                waterAt(sample.fields, water) &&
                water.shore > 1.6
            ) {
                glints.push(x, screenY);
            }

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
                lifts[index] = Math.max(0, row - y);
            }

            filledFrom = top;
        }
    }
}

/** Lists the plants rooted in a chunk. */
function gatherPlants(gen: WorldGen, cx: number, cy: number, clearings: readonly Clearing[]): PlacedPlant[] {
    const originX = cx * CHUNK_PX;
    const originY = cy * CHUNK_PX;
    const fields = {} as Fields;
    const plants: PlacedPlant[] = [];

    const firstRow = Math.floor(originY / SPOT_HEIGHT) - 1;
    const lastRow = Math.ceil((originY + CHUNK_PX) / SPOT_HEIGHT) + 1;
    const firstColumn = Math.floor(originX / SPOT_WIDTH) - 2;
    const lastColumn = Math.ceil((originX + CHUNK_PX) / SPOT_WIDTH) + 1;

    for (let row = firstRow; row <= lastRow; row++) {
        for (let column = firstColumn; column <= lastColumn; column++) {
            const planting = plantingAt(gen, column, row, clearings, fields);

            if (
                planting &&
                planting.x >= originX &&
                planting.x < originX + CHUNK_PX &&
                planting.y >= originY &&
                planting.y < originY + CHUNK_PX
            ) {
                const { kind, variant, x, y, elevation } = planting;

                plants.push({ kind, variant, x, y, lift: mountainLift(elevation) });
            }
        }
    }

    return plants.sort((a, b) => a.y - b.y);
}

/** Ground of a chunk sketched at a sixteenth of the pixels, to stand in while the real one is made. */
export interface ChunkSketch {
    cx: number;
    cy: number;
    season: Season;
    /** Pixels along each side. */
    size: number;
    rgba: Uint8ClampedArray<ArrayBuffer>;
}

/** Each pixel of a sketch stands for this many ground pixels along a side. */
export const SKETCH_BLOCK = 4;

/**
 * A quick, flat sketch of the ground: colours worked out for a block of pixels at a time from
 * a coarser sampling. It is only seen until the real ground arrives, so it leaves out the lift of
 * mountains, plants, glints and rifts.
 */
export function sketchChunk(
    gen: WorldGen,
    cx: number,
    cy: number,
    season: Season,
    clearings: readonly Clearing[] = [],
): ChunkSketch {
    const size = CHUNK_PX / SKETCH_BLOCK;
    const rgba = new Uint8ClampedArray(size * size * 4);
    const originX = cx * CHUNK_PX;
    const originY = cy * CHUNK_PX;
    const sampler = new FieldSampler(gen, originX, originY, CHUNK_PX, CHUNK_PX, 16);
    const color: Rgb = [0, 0, 0];
    const sample: SurfaceSample = {
        fields: {} as Fields,
        slopeX: 0,
        slopeY: 0,
        variation: 0,
        grain: 0,
        lawn: 0,
    };

    for (let row = 0; row < size; row++) {
        for (let column = 0; column < size; column++) {
            const x = column * SKETCH_BLOCK + SKETCH_BLOCK / 2;
            const y = row * SKETCH_BLOCK + SKETCH_BLOCK / 2;

            sampler.read(x, y, sample);
            sample.lawn = lawnAmount(clearings, originX + x, originY + y);
            terrainColor(color, gen, sample, season);
            rgba.set([color[0], color[1], color[2], 255], (row * size + column) * 4);
        }
    }

    return { cx, cy, season, size, rgba };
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
    const lift = new Uint8Array(pixelCount);
    const glints: number[] = [];
    const sampler = new FieldSampler(gen, cx * CHUNK_PX, cy * CHUNK_PX, CHUNK_PX, CHUNK_PX + MAX_LIFT);

    renderGround(gen, sampler, season, rgba, rift, lift, clearings, glints);

    return {
        cx,
        cy,
        season,
        rgba,
        rift,
        lift,
        plants: gatherPlants(gen, cx, cy, clearings),
        glints: Uint16Array.from(glints),
    };
}
