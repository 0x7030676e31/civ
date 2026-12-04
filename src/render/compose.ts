import type { Season } from "../content/palette";
import type { Settlement } from "../settlement/settlement";
import { CHUNK_PX, type ChunkData, type PlacedPlant } from "../world/chunk";
import { isTree } from "../world/vegetation";
import { paintRoads } from "./art/ground";
import { paintPlant, paintStump, PLANT_VARIANTS, type PlantKind } from "./art/vegetation";
import { buildLookup, gridToRgba, type KeyGrid, type Remap } from "./pixels";

export interface PlantImage {
    width: number;
    height: number;
    rgba: Uint8ClampedArray;
}

const images = new Map<string, PlantImage>();

function toImage(grid: KeyGrid, remap?: Remap): PlantImage {
    return { width: grid.width, height: grid.height, rgba: gridToRgba(grid, buildLookup(remap)) };
}

function plantImage(kind: PlantKind | "stump", variant: number, season: Season): PlantImage {
    const key = `${kind}:${variant % PLANT_VARIANTS}:${season}`;
    let image = images.get(key);

    if (!image) {
        if (kind === "stump") {
            image = toImage(paintStump(variant));
        } else {
            const { grid, remap } = paintPlant(kind, variant % PLANT_VARIANTS, season);

            image = toImage(grid, remap);
        }

        images.set(key, image);
    }

    return image;
}

/** Where the top left of a plant picture goes, in world pixels as seen on screen. */
export function plantOrigin(plant: PlacedPlant, width: number, height: number) {
    return {
        left: plant.x - (width >> 1),
        top: plant.y - plant.lift - height + (isTree(plant.kind) ? 4 : 2),
    };
}

/** Draws a plant into a chunk, hiding the parts behind terrain that lies further south. */
function stamp(
    rgba: Uint8ClampedArray,
    chunk: ChunkData,
    image: PlantImage,
    left: number,
    top: number,
    footY: number,
) {
    const originY = chunk.cy * CHUNK_PX;

    for (let sy = Math.max(0, -top); sy < image.height && top + sy < CHUNK_PX; sy++) {
        const y = top + sy;

        for (let sx = Math.max(0, -left); sx < image.width && left + sx < CHUNK_PX; sx++) {
            const from = (sy * image.width + sx) * 4;
            const alpha = image.rgba[from + 3]! / 255;
            const index = y * CHUNK_PX + left + sx;

            if (alpha === 0 || originY + y + chunk.lift[index]! > footY + 8) {
                continue;
            }

            for (let channel = 0; channel < 3; channel++) {
                const to = index * 4 + channel;

                rgba[to] = rgba[to]! + (image.rgba[from + channel]! - rgba[to]!) * alpha;
            }
        }
    }
}

/** Builds the picture of a chunk as it currently is: ground, then roads, then whatever still grows. */
export function composeChunk(chunk: ChunkData, settlement: Settlement | null, out: Uint8ClampedArray) {
    const originX = chunk.cx * CHUNK_PX;
    const originY = chunk.cy * CHUNK_PX;

    out.set(chunk.rgba);

    if (settlement?.roads.size) {
        paintRoads(out, chunk.lift, CHUNK_PX, originX, originY, settlement);
    }

    for (const plant of chunk.plants) {
        let kind: PlantKind | "stump" = plant.kind;

        if (settlement?.isRemoved(plant)) {
            // Only some felled trees leave a stump behind, or old woods would be paved with them.
            if (!isTree(plant.kind) || plant.variant % 2 || !settlement.leavesStump(plant)) {
                continue;
            }

            kind = "stump";
        }

        const image = plantImage(kind, plant.variant, chunk.season);
        const { left, top } =
            kind === "stump"
                ? { left: plant.x - 6, top: plant.y - plant.lift - 7 }
                : plantOrigin(plant, image.width, image.height);

        stamp(out, chunk, image, left - originX, top - originY, plant.y);
    }
}
