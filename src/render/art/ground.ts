import { hash01 } from "../../core/rng";
import { hexToRgb } from "../../content/palette";
import { TILE } from "../../world/worldgen";

export interface RoadGrid {
    hasRoad(tx: number, ty: number): boolean;
    hasFoundation(tx: number, ty: number): boolean;
    /** Where entrances open onto a tile, in world pixels. */
    entrances(tx: number, ty: number): { x: number; y: number }[];
}

type Segment = [number, number, number, number];

const DIRT = hexToRgb("#c89d6a");
const DIRT_LIGHT = hexToRgb("#d9b47e");
const DIRT_EDGE = hexToRgb("#a98255");
const PEBBLE = hexToRgb("#e5d3ad");

const HALF_WIDTH = 5.5;

/** How widely inner corners are rounded off, in pixels. */
const ROUNDING = 5;

/**
 * The pieces of road that start on one tile: links to its four straight
 * neighbours, and diagonal links where no straight route already joins the two.
 */
function segmentsFrom(grid: RoadGrid, tx: number, ty: number): Segment[] {
    if (!grid.hasRoad(tx, ty)) {
        return [];
    }

    const x = (tx + 0.5) * TILE;
    const y = (ty + 0.5) * TILE;
    const segments: Segment[] = [[x, y, x, y]];
    const link = (dx: number, dy: number) => segments.push([x, y, x + dx * TILE, y + dy * TILE]);

    if (grid.hasRoad(tx + 1, ty)) {
        link(1, 0);
    }

    if (grid.hasRoad(tx, ty + 1)) {
        link(0, 1);
    }

    for (const side of [-1, 1]) {
        if (grid.hasRoad(tx + side, ty + 1) && !grid.hasRoad(tx + side, ty) && !grid.hasRoad(tx, ty + 1)) {
            link(side, 1);
        }
    }

    return segments;
}

/** Four road tiles in a square merge into paved ground. */
function isPlaza(grid: RoadGrid, tx: number, ty: number): boolean {
    return (
        grid.hasRoad(tx, ty) &&
        grid.hasRoad(tx + 1, ty) &&
        grid.hasRoad(tx, ty + 1) &&
        grid.hasRoad(tx + 1, ty + 1)
    );
}

interface Neighbourhood {
    segments: Segment[];
    plazas: [number, number][];
}

/** A short path from a road up to the doorway it serves. */
function approaches(grid: RoadGrid, tx: number, ty: number): Segment[] {
    if (!grid.hasRoad(tx, ty)) {
        return [];
    }

    const x = (tx + 0.5) * TILE;
    const y = (ty + 0.5) * TILE;

    return grid.entrances(tx, ty).map((door) => [x, y, door.x, door.y - 2]);
}

function neighbourhood(grid: RoadGrid, tx: number, ty: number): Neighbourhood | null {
    const found: Neighbourhood = { segments: [], plazas: [] };

    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
            found.segments.push(...segmentsFrom(grid, tx + dx, ty + dy));
            found.segments.push(...approaches(grid, tx + dx, ty + dy));

            if (isPlaza(grid, tx + dx, ty + dy)) {
                found.plazas.push([(tx + dx + 0.5) * TILE, (ty + dy + 0.5) * TILE]);
            }
        }
    }

    return found.segments.length ? found : null;
}

function distanceToSegment(x: number, y: number, [x1, y1, x2, y2]: Segment): number {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = dx * dx + dy * dy || 1;
    const along = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / length));

    return Math.hypot(x - x1 - dx * along, y - y1 - dy * along);
}

/** Signed distance to the edge of the road, negative on it, with rounded joins. */
function roadEdge(near: Neighbourhood, x: number, y: number): number {
    let first = Infinity;
    let second = Infinity;

    for (const segment of near.segments) {
        const distance = distanceToSegment(x, y, segment);

        if (distance < first - 0.01) {
            second = first;
            first = distance;
        } else if (distance < second && distance > first + 0.01) {
            second = distance;
        }
    }

    const overlap = Math.max(0, ROUNDING - (second - first)) / ROUNDING;
    let edge = first - overlap * overlap * ROUNDING * 0.3 - HALF_WIDTH;

    for (const [left, top] of near.plazas) {
        const outsideX = Math.max(left - x, 0, x - left - TILE);
        const outsideY = Math.max(top - y, 0, y - top - TILE);

        edge = Math.min(edge, Math.hypot(outsideX, outsideY) - HALF_WIDTH);
    }

    return edge;
}

/**
 * Paints the roads of an area straight into a ground picture. `lift` says which
 * world row every pixel shows, so that roads follow the shape of the land.
 */
export function paintRoads(
    rgba: Uint8ClampedArray,
    lift: Uint8Array,
    size: number,
    originX: number,
    originY: number,
    grid: RoadGrid,
) {
    const cache = new Map<number, Neighbourhood | null>();
    const columns = size / TILE + 1;

    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const index = y * size + x;
            const worldX = originX + x;
            const worldY = originY + y + lift[index]!;
            const tx = Math.floor(worldX / TILE);
            const ty = Math.floor(worldY / TILE);
            const key = (ty - Math.floor(originY / TILE)) * columns + (tx - Math.floor(originX / TILE));
            let near = cache.get(key);

            if (near === undefined) {
                near = neighbourhood(grid, tx, ty);
                cache.set(key, near);
            }

            if (!near) {
                continue;
            }

            const wobble = Math.sin(worldX * 0.23 + worldY * 0.09) * 0.8 + Math.sin(worldY * 0.31) * 0.6;
            const edge = roadEdge(near, worldX + 0.5, worldY + 0.5) + wobble;

            if (edge > 2.5) {
                continue;
            }

            const speck = hash01(worldX >> 1, worldY >> 1, 9);
            const color = edge > 0 ? DIRT_EDGE : speck > 0.975 ? PEBBLE : edge < -3 ? DIRT_LIGHT : DIRT;
            const alpha = edge > 1.2 ? 0.35 : edge > 0 ? 0.72 : 1;

            for (let channel = 0; channel < 3; channel++) {
                const at = index * 4 + channel;

                rgba[at] = rgba[at]! + (color[channel]! - rgba[at]!) * alpha;
            }
        }
    }
}

const EARTH = hexToRgb("#bd9e70");
const EARTH_SHADE = hexToRgb("#b29366");
const EARTH_EDGE = hexToRgb("#9c8058");
const STONE = hexToRgb("#c2b6a0");
const STONE_SHADE = hexToRgb("#877a6c");

/** How far trodden ground spreads beyond the tiles of a foundation. */
const APRON = 1.5;

/** Signed distance to the nearest foundation tile around a pixel, negative inside. */
function foundationEdge(grid: RoadGrid, x: number, y: number): number {
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    let nearest = Infinity;

    if (grid.hasFoundation(tx, ty)) {
        // Inside: how close is the nearest open side?
        let inside = TILE;

        if (!grid.hasFoundation(tx - 1, ty)) {
            inside = Math.min(inside, x - tx * TILE);
        }

        if (!grid.hasFoundation(tx + 1, ty)) {
            inside = Math.min(inside, (tx + 1) * TILE - x);
        }

        if (!grid.hasFoundation(tx, ty - 1)) {
            inside = Math.min(inside, y - ty * TILE);
        }

        if (!grid.hasFoundation(tx, ty + 1)) {
            inside = Math.min(inside, (ty + 1) * TILE - y);
        }

        return -inside - APRON;
    }

    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
            if (grid.hasFoundation(tx + dx, ty + dy)) {
                const outsideX = Math.max((tx + dx) * TILE - x, 0, x - (tx + dx + 1) * TILE);
                const outsideY = Math.max((ty + dy) * TILE - y, 0, y - (ty + dy + 1) * TILE);

                nearest = Math.min(nearest, Math.hypot(outsideX, outsideY) - APRON);
            }
        }
    }

    return nearest;
}

/**
 * Paints foundations over a ground picture: soft patches of packed earth, edged
 * here and there with stones, that run together with the paths.
 */
export function paintFoundations(
    rgba: Uint8ClampedArray,
    lift: Uint8Array,
    size: number,
    originX: number,
    originY: number,
    grid: RoadGrid,
) {
    const nearby = new Map<number, boolean>();
    const columns = size / TILE + 1;

    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const index = y * size + x;
            const worldX = originX + x;
            const worldY = originY + y + lift[index]!;
            const tx = Math.floor(worldX / TILE);
            const ty = Math.floor(worldY / TILE);
            const key = (ty - Math.floor(originY / TILE)) * columns + (tx - Math.floor(originX / TILE));
            let any = nearby.get(key);

            if (any === undefined) {
                any = [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => grid.hasFoundation(tx + dx, ty + dy)));
                nearby.set(key, any);
            }

            if (!any) {
                continue;
            }

            const wobble =
                Math.sin(worldX * 0.37 + worldY * 0.13) * 0.9 + Math.sin(worldY * 0.43 - worldX * 0.11) * 0.7;
            const edge = foundationEdge(grid, worldX + 0.5, worldY + 0.5) + wobble;

            if (edge > 2) {
                continue;
            }

            // Edging stones, a few pixels across, scattered along the rim.
            const stone = edge < 0.5 && edge > -3.5 && hash01(worldX >> 2, worldY >> 1, 31) > 0.74;

            if (stone) {
                rgba.set(worldY % 2 === 1 ? STONE_SHADE : STONE, index * 4);
                continue;
            }

            const color =
                edge > -1 ? EARTH_EDGE : hash01(worldX >> 2, worldY >> 2, 47) > 0.62 ? EARTH_SHADE : EARTH;
            const alpha = edge > 1 ? 0.3 : edge > 0 ? 0.55 : edge > -3 ? 0.75 : 0.88;

            for (let channel = 0; channel < 3; channel++) {
                const at = index * 4 + channel;

                rgba[at] = rgba[at]! + (color[channel]! - rgba[at]!) * alpha;
            }
        }
    }
}
