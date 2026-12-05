import { hash01, hash3 } from "../core/rng";
import { BIOMES, type BiomeDef } from "../content/biomes";
import { PLANT_VARIANTS, type PlantKind } from "../render/art/vegetation";
import { isSteep, ROCK_LINE } from "./land";
import { smoothstep } from "./math";
import { waterAt, type Water } from "./water";
import { TILE, type Fields, type WorldGen } from "./worldgen";

/** Distance between planting spots in world pixels. */
export const SPOT_WIDTH = 13;
export const SPOT_HEIGHT = 10;

/** An ellipse that is kept free of trees, such as a settlement clearing. */
export interface Clearing {
    x: number;
    y: number;
    radiusX: number;
    radiusY: number;
}

export interface Planting {
    kind: PlantKind;
    variant: number;
    /** Ground position of the plant's foot in world pixels. */
    x: number;
    y: number;
    /** Ground elevation at the foot. */
    elevation: number;
}

const TREES: Partial<Record<PlantKind, true>> = { oak: true, pine: true, palm: true, jungle: true };

export function isTree(kind: PlantKind): boolean {
    return TREES[kind] === true;
}

/** How thickly trees close in at a spot, from 0 (clearing) to 1 (deep woods). */
export function canopyCover(biome: BiomeDef, grove: number): number {
    if (biome.id === "forest" || biome.id === "taiga" || biome.id === "jungle") {
        return smoothstep(-0.34, -0.08, grove);
    }

    return biome.groveTree ? smoothstep(0.24, 0.42, grove) : 0;
}

function choosePlant(biome: BiomeDef, grove: number, roll: number): PlantKind | null {
    const cover = canopyCover(biome, grove);
    const woodland = biome.id === "forest" || biome.id === "taiga" || biome.id === "jungle";

    if (biome.groveTree && roll < cover * 0.7) {
        return biome.groveTree;
    }

    let threshold = biome.groveTree ? cover * 0.7 : 0;

    for (const [kind, chance] of Object.entries(biome.plants) as [PlantKind, number][]) {
        // Inside woodland, the canopy cover thins trees out towards clearings.
        threshold += woodland && isTree(kind) ? chance * cover : chance;

        if (roll < threshold) {
            return kind;
        }
    }

    if (woodland && roll > 0.8) {
        return roll > 0.9 ? "tuft" : "flowers";
    }

    return null;
}

const probe = {} as Fields;
const probeWater: Water = { shore: 0, depth: 0 };

/** Whether the whole base of a plant stands on dry ground, not just its centre. */
function standsDry(gen: WorldGen, x: number, y: number, reach: number): boolean {
    const around = [
        [-reach, 0],
        [reach, 0],
        [0, 4],
        [0, -4],
    ] as const;

    return around.every(([dx, dy]) => {
        gen.fields((x + dx) / TILE, (y + dy) / TILE, probe);

        return !waterAt(probe, probeWater);
    });
}

/** Decides what grows at one planting spot. Pure, so neighbouring chunks agree. */
export function plantingAt(
    gen: WorldGen,
    column: number,
    row: number,
    clearings: readonly Clearing[],
    fields: Fields,
): Planting | null {
    if (gen.flat) {
        return null;
    }

    const seed = gen.seed;
    const stagger = row % 2 === 0 ? 0 : SPOT_WIDTH / 2;
    const x = Math.round(column * SPOT_WIDTH + stagger + (hash01(column, row, seed ^ 101) - 0.5) * 10);
    const y = Math.round(row * SPOT_HEIGHT + (hash01(column, row, seed ^ 202) - 0.5) * 9);

    gen.fields(x / TILE, y / TILE, fields);

    const biome = BIOMES[gen.classify(fields)];

    if (biome.water || fields.elevation > ROCK_LINE) {
        return null;
    }

    const kind = choosePlant(biome, fields.grove, hash01(column, row, seed ^ 303));

    if (!kind) {
        return null;
    }

    for (const clearing of clearings) {
        const distance = Math.hypot((x - clearing.x) / clearing.radiusX, (y - clearing.y) / clearing.radiusY);
        const ragged = 1 + (hash01(column, row, seed ^ 404) - 0.5) * 0.3;

        if (distance < ragged && (isTree(kind) || distance < 0.8)) {
            return null;
        }
    }

    const { elevation } = fields;

    if (!standsDry(gen, x, y, isTree(kind) ? 7 : 9) || isSteep(gen, x / TILE, y / TILE, elevation)) {
        return null;
    }

    return { kind, variant: hash3(column, row, seed ^ 505) % PLANT_VARIANTS, x, y, elevation };
}
