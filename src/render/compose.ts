import { entranceOf, type Settlement } from "../settlement/settlement";
import { CHUNK_PX, type ChunkData, type PlacedPlant } from "../world/chunk";
import { isTree } from "../world/vegetation";
import { paintFoundations, paintRoads, type RoadGrid } from "./art/ground";

/** Where the top left of a plant picture goes, in world pixels as seen on screen. */
export function plantOrigin(plant: PlacedPlant, width: number, height: number) {
    return {
        left: plant.x - (width >> 1),
        top: plant.y - plant.lift - height + (isTree(plant.kind) ? 4 : 2),
    };
}

/** Builds the ground of a chunk as it currently is: the land plus whatever has been laid on it. */
export function composeChunk(chunk: ChunkData, settlement: Settlement | null, out: Uint8ClampedArray) {
    out.set(chunk.rgba);

    if (!settlement) {
        return;
    }

    const grid: RoadGrid = {
        hasRoad: (tx, ty) => settlement.hasRoad(tx, ty),
        hasFoundation: (tx, ty) => settlement.hasFoundation(tx, ty),
        roadTier: (tx, ty) => settlement.roadTier(tx, ty),
        floorTier: (tx, ty) => settlement.floorTier(tx, ty),
        entrances: (tx, ty) => settlement.entrancesOnto(tx, ty).map(entranceOf),
    };
    const originX = chunk.cx * CHUNK_PX;
    const originY = chunk.cy * CHUNK_PX;

    if (settlement.roads.size) {
        paintRoads(out, chunk.lift, CHUNK_PX, originX, originY, grid);
    }

    if (settlement.foundations.size) {
        paintFoundations(out, chunk.lift, CHUNK_PX, originX, originY, grid);
    }
}
