import type { KeyGrid } from "../../render/pixels";

export type SpriteKind = "building" | "prop" | "unit" | "animal" | "icon";

export interface LightSource {
    /** Offset from the middle of the footprint's bottom edge: across, and up. */
    x: number;
    up: number;
    radius: number;
    color: number;
    flicker?: number;
}

export interface SpriteDef {
    id: string;
    name: string;
    kind: SpriteKind;
    /** Era the sprite belongs to (1 to 10), if any. */
    era?: number;
    fps: number;
    /** Ground a building covers, in tiles: width, depth. */
    footprint?: [number, number];
    /** Ground covered with the way in to the west or east, where that is not the footprint swapped about. */
    sideFootprint?: [number, number];
    /**
     * What a structure needs beneath it. "foundation": laid automatically with it.
     * "ground": stands on bare earth. "street": only on a road or foundation.
     */
    placement?: "foundation" | "ground" | "street";
    /** Has no way in of its own: it can be walked up to from any side, whichever way it faces. */
    open?: boolean;
    /** Where the entrance is, across from the middle of the footprint, in pixels. */
    door?: number;
    /** Windows, lamps and fires that shine at night. */
    lights?: LightSource[];
    /** Where they are once turned with the way in to the west, if not where the front has them. */
    sideLights?: LightSource[];
    /** Builds every animation. `variant` selects a recolour or role, where supported. */
    build: (variant?: string) => Record<string, KeyGrid[]>;
}
