/// <reference lib="webworker" />
import type { Season } from "../content/palette";
import { generateChunk, type ChunkData } from "../world/chunk";
import type { Clearing } from "../world/vegetation";
import { WorldGen } from "../world/worldgen";

export interface ChunkRequest {
    seed: string;
    cx: number;
    cy: number;
    season: Season;
    clearings: Clearing[];
}

export interface ChunkResponse {
    seed: string;
    chunk: ChunkData;
}

let generator: WorldGen | null = null;
let generatorSeed = "";

self.onmessage = (event: MessageEvent<ChunkRequest>) => {
    const { seed, cx, cy, season, clearings } = event.data;

    if (!generator || generatorSeed !== seed) {
        generator = new WorldGen(seed);
        generatorSeed = seed;
    }

    const chunk = generateChunk(generator, cx, cy, season, clearings);
    const response: ChunkResponse = { seed, chunk };

    (self as unknown as Worker).postMessage(response, [
        chunk.rgba.buffer,
        chunk.rift.buffer,
        chunk.lift.buffer,
        chunk.glints.buffer,
    ]);
};
