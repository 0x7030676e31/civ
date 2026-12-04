import { CanvasSource, Rectangle, Texture } from "pixi.js";
import type { Season } from "../content/palette";
import { paintPlant, paintStump, PLANT_VARIANTS, type PlantKind } from "./art/vegetation";
import { gridToCanvas } from "./canvasSprites";

const textures = new WeakMap<HTMLCanvasElement, Texture>();

export function canvasTexture(canvas: HTMLCanvasElement): Texture {
    let texture = textures.get(canvas);

    if (!texture) {
        texture = new Texture({ source: new CanvasSource({ resource: canvas, scaleMode: "nearest" }) });
        textures.set(canvas, texture);
    }

    return texture;
}

export type PlantArt = PlantKind | "stump";

const KINDS: PlantArt[] = [
    "oak",
    "pine",
    "palm",
    "jungle",
    "cactus",
    "bush",
    "rock",
    "reeds",
    "flowers",
    "tuft",
    "stump",
];

const CELL = 40;

const atlases = new Map<Season, Map<string, Texture>>();

/**
 * All vegetation of a season packed into one picture, so that thousands of plants
 * can be drawn in very few batches.
 */
function buildAtlas(season: Season): Map<string, Texture> {
    const canvas = document.createElement("canvas");

    canvas.width = CELL * PLANT_VARIANTS;
    canvas.height = CELL * KINDS.length;

    const context = canvas.getContext("2d")!;
    const frames: [string, Rectangle][] = [];

    KINDS.forEach((kind, row) => {
        for (let variant = 0; variant < PLANT_VARIANTS; variant++) {
            const plant =
                kind === "stump"
                    ? { grid: paintStump(variant), remap: undefined }
                    : paintPlant(kind, variant, season);
            const image = gridToCanvas(plant.grid, plant.remap);
            const x = variant * CELL;
            const y = row * CELL;

            context.drawImage(image, x, y);
            frames.push([`${kind}:${variant}`, new Rectangle(x, y, image.width, image.height)]);
        }
    });

    const source = new CanvasSource({ resource: canvas, scaleMode: "nearest" });

    return new Map(frames.map(([key, frame]) => [key, new Texture({ source, frame })]));
}

export function plantTexture(kind: PlantArt, variant: number, season: Season): Texture {
    let atlas = atlases.get(season);

    if (!atlas) {
        atlas = buildAtlas(season);
        atlases.set(season, atlas);
    }

    return atlas.get(`${kind}:${variant % PLANT_VARIANTS}`)!;
}
