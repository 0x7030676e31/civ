import { hushedGrid, infusedGrid, mossedGrid, wokenGrid } from "./art/flux";
import { buildLookup, gridToRgba, type KeyGrid, type Remap } from "./pixels";
import { getAnimations, getSpriteDef } from "./sprites";

/** Turns a KeyGrid into a canvas that can be drawn with drawImage. Main thread only. */
export function gridToCanvas(grid: KeyGrid, remap?: Remap): HTMLCanvasElement {
    const canvas = document.createElement("canvas");

    canvas.width = grid.width;
    canvas.height = grid.height;
    canvas
        .getContext("2d")!
        .putImageData(new ImageData(gridToRgba(grid, buildLookup(remap)), grid.width, grid.height), 0, 0);

    return canvas;
}

const cache = new Map<string, HTMLCanvasElement[]>();

/** What Flux has done to the look of a thing. */
export type Effect = "infused" | "woken" | "mossed" | "hushed";

const EFFECTS: Record<Effect, (grid: KeyGrid) => KeyGrid> = {
    infused: infusedGrid,
    woken: wokenGrid,
    mossed: mossedGrid,
    hushed: hushedGrid,
};

export function animationFrames(
    id: string,
    animation = "idle",
    variant?: string,
    effect?: Effect,
): HTMLCanvasElement[] {
    const key = `${id}:${animation}:${variant ?? ""}:${effect ?? ""}`;
    let frames = cache.get(key);

    if (!frames) {
        const grids = getAnimations(id, variant)[animation];

        if (!grids) {
            throw new Error(`Sprite "${id}" has no animation "${animation}"`);
        }

        frames = grids.map((grid) => gridToCanvas(effect ? EFFECTS[effect](grid) : grid));
        cache.set(key, frames);
    }

    return frames;
}

/** The frame to show at a given time in seconds. */
export function frameAt(
    id: string,
    time: number,
    options: { animation?: string; variant?: string; phase?: number; speed?: number; effect?: Effect } = {},
): HTMLCanvasElement {
    const frames = animationFrames(id, options.animation, options.variant, options.effect);
    const fps = getSpriteDef(id).fps * (options.speed ?? 1);

    return frames[Math.floor(time * fps + (options.phase ?? 0)) % frames.length]!;
}
