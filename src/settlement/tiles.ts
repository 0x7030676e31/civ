import { TILE } from "../world/worldgen";

export interface Tile {
    tx: number;
    ty: number;
}

/** A rectangle of tiles, used to tell the renderer what changed. */
export interface TileArea extends Tile {
    width: number;
    height: number;
}

const OFFSET = 1 << 20;
const SPAN = 1 << 21;

/** One number per tile, for use in sets and maps. */
export function tileKey(tx: number, ty: number): number {
    return (ty + OFFSET) * SPAN + (tx + OFFSET);
}

export function tileOf(x: number, y: number): Tile {
    return { tx: Math.floor(x / TILE), ty: Math.floor(y / TILE) };
}

/** The world pixel at the middle of a tile. */
export function tileCenter(tx: number, ty: number): { x: number; y: number } {
    return { x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE };
}

/** The tiles a straight drag passes through. */
export function tileLine(from: Tile, to: Tile): Tile[] {
    const steps = Math.max(Math.abs(to.tx - from.tx), Math.abs(to.ty - from.ty));

    return Array.from({ length: steps + 1 }, (_, step) => {
        const amount = steps ? step / steps : 0;

        return {
            tx: Math.round(from.tx + (to.tx - from.tx) * amount),
            ty: Math.round(from.ty + (to.ty - from.ty) * amount),
        };
    });
}
