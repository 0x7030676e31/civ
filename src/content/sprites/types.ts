import type { KeyGrid } from "../../render/pixels";

export type SpriteKind = "building" | "prop" | "unit" | "animal" | "icon";

export interface SpriteDef {
    id: string;
    name: string;
    kind: SpriteKind;
    /** Era the sprite belongs to (1 to 10), if any. */
    era?: number;
    fps: number;
    /** Ground a building covers, in tiles: width, depth. */
    footprint?: [number, number];
    /** Builds every animation. `variant` selects a recolour or role, where supported. */
    build: (variant?: string) => Record<string, KeyGrid[]>;
}
