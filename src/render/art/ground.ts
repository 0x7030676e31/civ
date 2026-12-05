import { hash01 } from "../../core/rng";
import { hexToRgb } from "../../content/palette";
import { TILE } from "../../world/worldgen";

export interface RoadGrid {
    hasRoad(tx: number, ty: number): boolean;
    hasFoundation(tx: number, ty: number): boolean;
    /** The grade laid on a tile, or 0. */
    roadTier(tx: number, ty: number): number;
    floorTier(tx: number, ty: number): number;
    /** Where entrances open onto a tile, in world pixels. */
    entrances(tx: number, ty: number): { x: number; y: number }[];
}

type Segment = [number, number, number, number];

const DIRT = hexToRgb("#c89d6a");
const DIRT_LIGHT = hexToRgb("#d9b47e");
const DIRT_EDGE = hexToRgb("#a98255");
const PEBBLE = hexToRgb("#e5d3ad");

const GRAVEL = hexToRgb("#b7a992");
const GRAVEL_LIGHT = hexToRgb("#d5cab3");
const GRAVEL_DARK = hexToRgb("#93856f");
const GRAVEL_EDGE = hexToRgb("#8a7a63");

const COBBLE = hexToRgb("#a79d9f");
const COBBLE_LIGHT = hexToRgb("#c6bdbb");
const COBBLE_SHADE = hexToRgb("#8d838c");
const MORTAR = hexToRgb("#6f6270");

const BOARD = hexToRgb("#ac7a50");
const BOARD_LIGHT = hexToRgb("#bd8c5e");
const BOARD_SEAM = hexToRgb("#764f38");

const FLAG = hexToRgb("#b9b1ac");
const FLAG_LIGHT = hexToRgb("#cbc4bd");
const FLAG_SEAM = hexToRgb("#857b80");

type Rgb = readonly number[];

/** The grade of the tile a pixel lies on, or failing that the best of those around it. */
function gradeAt(tierOf: (tx: number, ty: number) => number, tx: number, ty: number): number {
    let best = tierOf(tx, ty);

    if (best) {
        return best;
    }

    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
            best = Math.max(best, tierOf(tx + dx, ty + dy));
        }
    }

    return best;
}

/** The colour of a road of some grade at a world pixel, `edge` being how far outside it lies. */
export function roadColor(tier: number, x: number, y: number, edge: number): Rgb {
    const speck = hash01(x >> 1, y >> 1, 9);

    if (tier >= 3) {
        if (edge > -1) {
            return edge > 0 ? DIRT_EDGE : MORTAR;
        }

        // Courses of cobbles, every other one set half a stone across.
        const row = Math.floor(y / 4);
        const across = x + (row % 2) * 3;
        const stone = hash01(Math.floor(across / 6), row, 17);

        if (y % 4 === 0 || across % 6 === 0) {
            return MORTAR;
        }

        return y % 4 === 1 && stone > 0.4 ? COBBLE_LIGHT : stone > 0.7 ? COBBLE_SHADE : COBBLE;
    }

    if (tier === 2) {
        if (edge > -1.5) {
            return GRAVEL_EDGE;
        }

        const grit = hash01(x, y, 23);

        return grit > 0.82 ? GRAVEL_LIGHT : grit < 0.2 ? GRAVEL_DARK : GRAVEL;
    }

    return edge > 0 ? DIRT_EDGE : speck > 0.975 ? PEBBLE : edge < -3 ? DIRT_LIGHT : DIRT;
}

/** The colour of a timber floor or stone flags at a world pixel. */
export function floorColor(tier: number, x: number, y: number, edge: number): Rgb {
    if (tier >= 3) {
        const row = Math.floor(y / 7);
        const across = x + (row % 2) * 4;

        if (edge > -1.2 || y % 7 === 0 || across % 9 === 0) {
            return FLAG_SEAM;
        }

        return hash01(Math.floor(across / 9), row, 53) > 0.6 ? FLAG_LIGHT : FLAG;
    }

    const row = Math.floor(y / 4);
    const joint = (x + Math.floor(hash01(row, 3, 61) * 19)) % 19 === 0;

    if (edge > -1.2 || y % 4 === 0 || joint) {
        return BOARD_SEAM;
    }

    return hash01(Math.floor(x / 19), row, 67) > 0.5 ? BOARD_LIGHT : BOARD;
}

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
    /** The segments among them that run up to an entrance. */
    doorways: Segment[];
}

/** A short path from a road up to the doorway it serves. */
function approaches(grid: RoadGrid, tx: number, ty: number): Segment[] {
    if (!grid.hasRoad(tx, ty)) {
        return [];
    }

    const x = (tx + 0.5) * TILE;
    const y = (ty + 0.5) * TILE;

    return grid.entrances(tx, ty).map((door) => [x, y, door.x, door.y]);
}

function neighbourhood(grid: RoadGrid, tx: number, ty: number): Neighbourhood | null {
    const found: Neighbourhood = { segments: [], plazas: [], doorways: [] };

    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
            const doorways = approaches(grid, tx + dx, ty + dy);

            found.doorways.push(...doorways);
            found.segments.push(...segmentsFrom(grid, tx + dx, ty + dy), ...doorways);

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

/** Whether a pixel of road is part of a path to a door that a foundation has covered. */
function onDoorway(grid: RoadGrid, near: Neighbourhood, x: number, y: number, wobble: number): boolean {
    return (
        near.doorways.some((segment) => distanceToSegment(x, y, segment) - HALF_WIDTH + wobble <= 2.5) &&
        foundationEdge(grid, x, y) <= 3
    );
}

/**
 * Paints the roads of an area straight into a ground picture. `lift` says which
 * world row every pixel shows, so that roads follow the shape of the land.
 * With `doorways` only the paths up to entrances are drawn, where they cross a
 * foundation: done once those are down, so that no path is buried under them.
 */
export function paintRoads(
    rgba: Uint8ClampedArray,
    lift: Uint8Array,
    size: number,
    originX: number,
    originY: number,
    grid: RoadGrid,
    doorways = false,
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

            if (edge > 2.5 || (doorways && !onDoorway(grid, near, worldX + 0.5, worldY + 0.5, wobble))) {
                continue;
            }

            const tier = gradeAt((atX, atY) => grid.roadTier(atX, atY), tx, ty);
            const color = roadColor(tier, worldX, worldY, edge);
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

            const tier = gradeAt((atX, atY) => grid.floorTier(atX, atY), tx, ty);

            if (tier > 1) {
                // Made floors have a crisp edge instead of trodden earth.
                if (edge <= 0.5) {
                    rgba.set(floorColor(tier, worldX, worldY, edge), index * 4);
                }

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
