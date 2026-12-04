import { hash01 } from "../../core/rng";
import { hexToRgb } from "../../content/palette";
import type { Clearing } from "../../world/vegetation";

export interface Segment {
    from: [number, number];
    to: [number, number];
}

const DIRT = hexToRgb("#c89d6a");
const DIRT_LIGHT = hexToRgb("#d9b47e");
const DIRT_EDGE = hexToRgb("#a98255");
const PEBBLE = hexToRgb("#e5d3ad");

const PATH_HALF_WIDTH = 6.5;

function distanceToSegment(x: number, y: number, { from, to }: Segment): number {
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const lengthSquared = dx * dx + dy * dy || 1;
    const along = Math.max(0, Math.min(1, ((x - from[0]) * dx + (y - from[1]) * dy) / lengthSquared));

    return Math.hypot(x - from[0] - dx * along, y - from[1] - dy * along);
}

export interface PathLayer {
    canvas: HTMLCanvasElement;
    x: number;
    y: number;
}

/**
 * Paints trodden dirt paths and the worn square of a settlement into one
 * transparent layer, with soft, slightly wandering edges.
 */
export function paintPaths(segments: Segment[], square: Clearing): PathLayer {
    const xs = segments.flatMap((segment) => [segment.from[0], segment.to[0]]);
    const ys = segments.flatMap((segment) => [segment.from[1], segment.to[1]]);
    const left = Math.floor(Math.min(...xs)) - 24;
    const top = Math.floor(Math.min(...ys)) - 24;
    const width = Math.ceil(Math.max(...xs)) - left + 24;
    const height = Math.ceil(Math.max(...ys)) - top + 24;
    const image = new ImageData(width, height);

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const worldX = left + x;
            const worldY = top + y;
            const wobble = Math.sin(worldX * 0.11 + worldY * 0.05) * 1.1 + Math.sin(worldY * 0.17) * 0.9;
            const plaza =
                (Math.hypot((worldX - square.x) / square.radiusX, (worldY - square.y) / square.radiusY) - 1) *
                square.radiusY;
            const path = Math.min(...segments.map((segment) => distanceToSegment(worldX, worldY, segment)));
            const edge = Math.min(path - PATH_HALF_WIDTH, plaza) + wobble;

            if (edge > 3) {
                continue;
            }

            const speck = hash01(worldX >> 1, worldY >> 1, 9);
            const color = edge > 0 ? DIRT_EDGE : speck > 0.975 ? PEBBLE : edge < -3.5 ? DIRT_LIGHT : DIRT;
            const index = (y * width + x) * 4;

            image.data.set(color, index);
            image.data[index + 3] = edge > 1.5 ? 90 : edge > 0 ? 180 : 255;
        }
    }

    const canvas = document.createElement("canvas");

    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d")!.putImageData(image, 0, 0);

    return { canvas, x: left, y: top };
}
