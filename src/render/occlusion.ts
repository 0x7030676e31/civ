import type { Season } from "../content/palette";
import { SHADOW_KEY } from "../content/palette";
import type { Settlement } from "../settlement/settlement";
import { mountainLift, MAX_LIFT } from "../world/relief";
import { TILE } from "../world/worldgen";
import { paintPlant, PLANT_VARIANTS } from "./art/vegetation";
import { gridToCanvas } from "./canvasSprites";
import { plantOrigin } from "./compose";
import type { KeyGrid } from "./pixels";

/** How far the terrain at a screen position is raised; used to find what lies in front. */
export type LiftAt = (x: number, y: number) => number;

/** A sprite placed in the world, in screen-space world pixels. */
export interface Placed {
    image: HTMLCanvasElement;
    left: number;
    top: number;
    /** Where it stands on the ground, in world pixels. */
    footY: number;
    flip?: boolean;
}

interface Cover {
    image: HTMLCanvasElement;
    x: number;
    y: number;
}

/** A plant picture without its soft shadow: only solid pixels can hide something. */
function solidOnly(grid: KeyGrid): KeyGrid {
    const shadow = SHADOW_KEY.charCodeAt(0);

    return { ...grid, pixels: grid.pixels.map((key) => (key === shadow ? 0 : key)) };
}

/**
 * Plants and mountains are part of the ground pictures, under every sprite. To put
 * a sprite behind one, the hidden pixels are cut out of the sprite itself, so
 * nothing in the scenery is ever painted twice.
 */
export class Occlusion {
    private scratch = document.createElement("canvas");
    private silhouettes = new Map<string, HTMLCanvasElement>();

    /** Returns the picture to draw for a sprite, with any hidden parts removed. */
    reveal(placed: Placed, settlement: Settlement, season: Season, liftAt: LiftAt): HTMLCanvasElement {
        const plants = this.plantsInFront(placed, settlement, season);
        const cliffs = this.terrainInFront(placed, liftAt);

        if (!plants.length && !cliffs.length) {
            return placed.image;
        }

        const { width, height } = placed.image;

        this.scratch.width = width;
        this.scratch.height = height;

        const context = this.scratch.getContext("2d")!;

        // The sprite is drawn mirrored here if needed, so the cover stays in world orientation.
        if (placed.flip) {
            context.setTransform(-1, 0, 0, 1, width, 0);
        }

        context.drawImage(placed.image, 0, 0);
        context.setTransform(1, 0, 0, 1, 0, 0);
        context.globalCompositeOperation = "destination-out";

        for (const plant of plants) {
            context.drawImage(plant.image, plant.x, plant.y);
        }

        for (const [x, y] of cliffs) {
            context.fillRect(x, y, 2, height - y);
        }

        context.globalCompositeOperation = "source-over";

        return this.scratch;
    }

    private silhouette(kind: Parameters<typeof paintPlant>[0], variant: number, season: Season) {
        const key = `${kind}:${variant % PLANT_VARIANTS}:${season}`;
        let image = this.silhouettes.get(key);

        if (!image) {
            const { grid, remap } = paintPlant(kind, variant % PLANT_VARIANTS, season);

            image = gridToCanvas(solidOnly(grid), remap);
            this.silhouettes.set(key, image);
        }

        return image;
    }

    private plantsInFront(placed: Placed, settlement: Settlement, season: Season): Cover[] {
        const { left, top, footY, image } = placed;
        const found: (Cover & { footY: number })[] = [];
        const firstColumn = Math.floor((left - 16) / TILE);
        const lastColumn = Math.floor((left + image.width + 16) / TILE);
        const lastRow = Math.floor((footY + 44) / TILE);

        for (let ty = Math.floor(footY / TILE); ty <= lastRow; ty++) {
            for (let tx = firstColumn; tx <= lastColumn; tx++) {
                for (const plant of settlement.terrain.at(tx, ty).plants) {
                    if (plant.y <= footY + 1 || settlement.isRemoved(plant)) {
                        continue;
                    }

                    const picture = this.silhouette(plant.kind, plant.variant, season);
                    const lift = mountainLift(plant.elevation);
                    const origin = plantOrigin({ ...plant, lift }, picture.width, picture.height);
                    const x = origin.left - left;
                    const y = origin.top - top;

                    if (
                        x < image.width &&
                        y < image.height &&
                        x + picture.width > 0 &&
                        y + picture.height > 0
                    ) {
                        found.push({ image: picture, x, y, footY: plant.y });
                    }
                }
            }
        }

        return found;
    }

    /** For each narrow column of the sprite, the height from which nearer ground covers it. */
    private terrainInFront({ left, top, footY, image }: Placed, liftAt: LiftAt): [number, number][] {
        const covered: [number, number][] = [];

        for (let x = 0; x < image.width; x += 2) {
            for (let y = 0; y < image.height; y += 2) {
                const lift = liftAt(left + x, top + y);

                if (lift > 0 && lift <= MAX_LIFT && top + y + lift > footY + 10) {
                    covered.push([x, y]);
                    break;
                }
            }
        }

        return covered;
    }
}
