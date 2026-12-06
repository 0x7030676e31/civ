/// <reference lib="webworker" />
import type { Season } from "../content/palette";
import { generateChunk, sketchChunk, type ChunkData, type ChunkSketch } from "../world/chunk";
import type { Clearing } from "../world/vegetation";
import { WorldGen } from "../world/worldgen";

export interface ChunkRequest {
    seed: string;
    cx: number;
    cy: number;
    season: Season;
    clearings: Clearing[];
    /** Only a quick sketch of the ground is wanted. */
    sketch?: boolean;
}

export type ChunkResponse = { seed: string; chunk: ChunkData } | { seed: string; sketch: ChunkSketch };

let generator: WorldGen | null = null;
let generatorSeed = "";

self.onmessage = (event: MessageEvent<ChunkRequest>) => {
    const { seed, cx, cy, season, clearings, sketch } = event.data;

    if (!generator || generatorSeed !== seed) {
        generator = new WorldGen(seed);
        generatorSeed = seed;
    }

    if (sketch) {
        const drawing = sketchChunk(generator, cx, cy, season, clearings);

        (self as unknown as Worker).postMessage({ seed, sketch: drawing } satisfies ChunkResponse, [
            drawing.rgba.buffer,
        ]);

        return;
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
