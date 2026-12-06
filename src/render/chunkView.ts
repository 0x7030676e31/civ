import { CanvasSource, Container, Sprite, Texture } from "pixi.js";
import type { Settlement } from "../settlement/settlement";
import { CHUNK_PX, type ChunkData, type PlacedPlant } from "../world/chunk";
import { isTree } from "../world/vegetation";
import { applyChaos, riftStrength } from "./colorize";
import { effectTextures } from "./effects/textures";
import { composeChunk, plantOrigin } from "./compose";
import type { Detail } from "./detail";
import type { StandingLayer } from "./layers";
import { plantTexture, type PlantArt } from "./textures";

/** Height of the slices that raised ground is cut into, by the world row it shows. */
const BAND = 32;
/** Ground raised less than this hides nothing worth cutting out. */
const BARELY_RAISED = 4;

/** What the finer movements of a chunk depend on in one frame. */
export interface AnimationFrame {
    detail: Detail;
    time: number;
    /** Counts frames. */
    count: number;
    swayPhase: number;
    wind: number;
    lean: number;
    length: number;
    /** How much sunlight there is to glint, 0 to 1. */
    light: number;
    left: number;
    right: number;
    top: number;
    bottom: number;
}

export interface PlantSprite {
    plant: PlacedPlant;
    sprite: Sprite;
    shadow: Sprite | null;
    /** Trees and tall grasses move with the wind. */
    sways: number;
    state: "standing" | "stump" | "gone";
}

const SWAY: Partial<Record<PlantArt, number>> = {
    oak: 1,
    pine: 0.7,
    palm: 1.4,
    jungle: 0.9,
    reeds: 2.4,
    bush: 0.5,
    flowers: 2,
    tuft: 2.6,
};

export function paintedTexture(width: number, height: number) {
    const canvas = document.createElement("canvas");

    canvas.width = width;
    canvas.height = height;

    return {
        canvas,
        texture: new Texture({ source: new CanvasSource({ resource: canvas, scaleMode: "nearest" }) }),
    };
}

/**
 * One chunk on screen: its ground picture, the slices of raised ground that can
 * hide things behind them, and a sprite for every plant rooted in it.
 */
export class ChunkView {
    readonly ground: Sprite;
    readonly plants: PlantSprite[] = [];
    /** Needs composing again because the grid changed. */
    stale = true;
    /** Only vegetation changed: the ground picture still holds. */
    plantsStale = false;
    /** Where rifts can open here, as the layer that breathes them reads it; null if nowhere. */
    rifts: Sprite | null = null;
    /** Which chaos level the ground was last painted with. */
    paintedKey = "";
    lastSeen = 0;
    /** 0 to 1 while appearing. */
    fade = 0;
    /** The chunk this one replaces, kept until the fade is over. */
    previous: ChunkView | null = null;

    private picture = new Uint8ClampedArray(CHUNK_PX * CHUNK_PX * 4);
    private canvas: HTMLCanvasElement;
    private bands: { sprite: Sprite; texture: Texture }[] = [];
    private glints: Sprite[] = [];
    private glintGroup = new Container();
    private shadowGroup = new Container();
    private swaying = false;
    private lean = Number.NaN;

    constructor(
        readonly data: ChunkData,
        private standing: StandingLayer,
        shadows: Container,
        water: Container,
    ) {
        const { canvas, texture } = paintedTexture(CHUNK_PX, CHUNK_PX);

        this.canvas = canvas;
        this.ground = new Sprite(texture);
        this.ground.position.set(data.cx * CHUNK_PX, data.cy * CHUNK_PX);

        for (let i = 0; i < data.glints.length; i += 2) {
            const glint = new Sprite(effectTextures().glint);

            glint.position.set(this.ground.x + data.glints[i]! - 2, this.ground.y + data.glints[i + 1]! - 1);
            glint.alpha = 0;
            this.glintGroup.addChild(glint);
            this.glints.push(glint);
        }

        const strength = new Uint8ClampedArray(CHUNK_PX * CHUNK_PX * 4);

        if (riftStrength(data, strength)) {
            const picture = paintedTexture(CHUNK_PX, CHUNK_PX);

            picture.canvas.getContext("2d")!.putImageData(new ImageData(strength, CHUNK_PX, CHUNK_PX), 0, 0);
            picture.texture.source.update();
            this.rifts = new Sprite(picture.texture);
            this.rifts.position.copyFrom(this.ground.position);
        }

        water.addChild(this.glintGroup);
        shadows.addChild(this.shadowGroup);

        for (const plant of data.plants) {
            const sprite = new Sprite(plantTexture(plant.kind, plant.variant, data.season));
            const shadow = isTree(plant.kind) ? new Sprite(sprite.texture) : null;

            // Anchored at the foot, so that swaying and shadows pivot about the ground.
            sprite.anchor.set(0, 1);

            if (shadow) {
                shadow.anchor.set(0.5, 0.92);
                shadow.tint = 0x000000;
                shadow.position.set(plant.x, plant.y - plant.lift);
                this.shadowGroup.addChild(shadow);
            }

            this.place(sprite, plant, sprite.texture);
            standing.add(sprite, plant.y);
            this.plants.push({ plant, sprite, shadow, sways: SWAY[plant.kind] ?? 0, state: "standing" });
        }
    }

    private place(sprite: Sprite, plant: PlacedPlant, texture: Texture) {
        const { left, top } = plantOrigin(plant, texture.width, texture.height);

        sprite.texture = texture;
        sprite.position.set(left, top + texture.height);
    }

    /** Shows each plant as the settlement has left it: standing, felled to a stump, or gone. */
    refreshPlants(settlement: Settlement) {
        this.plantsStale = false;

        for (const entry of this.plants) {
            const { plant, sprite, shadow } = entry;
            const removed = settlement.isRemoved(plant);
            // Only some felled trees leave a stump behind, or old woods would be paved with them.
            const stump =
                removed && isTree(plant.kind) && plant.variant % 2 === 0 && settlement.leavesStump(plant);
            const state = !removed ? "standing" : stump ? "stump" : "gone";

            if (state === entry.state) {
                continue;
            }

            entry.state = state;
            sprite.visible = state !== "gone";
            sprite.skew.x = 0;
            entry.sways = state === "standing" ? (SWAY[plant.kind] ?? 0) : 0;

            if (state === "stump") {
                sprite.texture = plantTexture("stump", plant.variant, this.data.season);
                sprite.position.set(plant.x - 6, plant.y - plant.lift + 2);
            } else if (state === "standing") {
                this.place(sprite, plant, plantTexture(plant.kind, plant.variant, this.data.season));
            }

            if (shadow) {
                shadow.visible = state === "standing";
            }
        }
    }

    paint(settlement: Settlement, chaos: number, buffer: Uint8ClampedArray<ArrayBuffer>, key: string) {
        const rebuild = this.stale;

        if (rebuild) {
            composeChunk(this.data, settlement, this.picture);
            this.refreshPlants(settlement);
            this.stale = false;
        }

        applyChaos(this.data, this.picture, chaos, buffer);
        this.canvas.getContext("2d")!.putImageData(new ImageData(buffer, CHUNK_PX, CHUNK_PX), 0, 0);
        this.ground.texture.source.update();
        this.paintedKey = key;

        if (rebuild) {
            this.buildBands(buffer);
        }
    }

    /**
     * Cuts the raised ground out into slices sorted among the sprites, so that
     * mountains hide whatever walks or grows behind them.
     */
    private buildBands(painted: Uint8ClampedArray) {
        this.destroyBands();

        const { lift, cx, cy } = this.data;
        const originY = cy * CHUNK_PX;
        const found = new Map<
            number,
            { left: number; top: number; right: number; bottom: number; pixels: number[] }
        >();

        for (let index = 0; index < lift.length; index++) {
            if (lift[index]! <= BARELY_RAISED) {
                continue;
            }

            const x = index % CHUNK_PX;
            const y = (index / CHUNK_PX) | 0;
            const band = Math.floor((originY + y + lift[index]!) / BAND);
            let slice = found.get(band);

            if (!slice) {
                slice = { left: x, top: y, right: x, bottom: y, pixels: [] };
                found.set(band, slice);
            }

            slice.left = Math.min(slice.left, x);
            slice.right = Math.max(slice.right, x);
            slice.top = Math.min(slice.top, y);
            slice.bottom = Math.max(slice.bottom, y);
            slice.pixels.push(index);
        }

        for (const [band, slice] of found) {
            const width = slice.right - slice.left + 1;
            const height = slice.bottom - slice.top + 1;
            const image = new ImageData(width, height);

            for (const index of slice.pixels) {
                const x = (index % CHUNK_PX) - slice.left;
                const y = ((index / CHUNK_PX) | 0) - slice.top;

                image.data.set(painted.subarray(index * 4, index * 4 + 4), (y * width + x) * 4);
            }

            const { canvas, texture } = paintedTexture(width, height);

            canvas.getContext("2d")!.putImageData(image, 0, 0);

            const sprite = new Sprite(texture);

            sprite.position.set(cx * CHUNK_PX + slice.left, originY + slice.top);
            this.standing.add(sprite, band * BAND - 1);
            this.bands.push({ sprite, texture });
        }
    }

    /** Hides or shows everything belonging to the chunk. */
    set visible(shown: boolean) {
        this.ground.visible = shown;

        if (this.rifts) {
            this.rifts.visible = shown;
        }

        for (const entry of this.plants) {
            entry.sprite.renderable = shown;
        }

        for (const { sprite } of this.bands) {
            sprite.visible = shown;
        }

        if (!shown) {
            this.glintGroup.visible = false;
            this.shadowGroup.visible = false;
        }
    }

    /** Wind in the leaves, leaning shadows and sunlight on the water, as far as detail allows. */
    animate(frame: AnimationFrame) {
        this.sway(frame);
        this.castShadows(frame);
        this.sparkle(frame);
    }

    private sway({ detail, swayPhase, wind, count, left, right, top, bottom }: AnimationFrame) {
        if (!detail.sway) {
            if (this.swaying) {
                this.swaying = false;

                for (const { sprite } of this.plants) {
                    sprite.skew.x = 0;
                }
            }

            return;
        }

        this.swaying = true;

        // Half the plants move each frame, which cannot be told apart from moving all of them.
        for (let i = count % 2; i < this.plants.length; i += 2) {
            const { plant, sprite, sways } = this.plants[i]!;

            if (!sways || plant.x < left || plant.x > right || plant.y < top || plant.y > bottom) {
                continue;
            }

            const gust = Math.sin(swayPhase + plant.x * 0.021 + plant.y * 0.013);

            sprite.skew.x = -(gust + wind * 0.8) * (0.006 + wind * 0.03) * sways;
        }
    }

    private castShadows({ detail, lean, length }: AnimationFrame) {
        this.shadowGroup.visible = detail.treeShadows;

        // The sun creeps: shadows are only redrawn when it has visibly moved.
        if (!detail.treeShadows || Math.abs(lean - this.lean) < 0.015) {
            return;
        }

        this.lean = lean;

        for (const { shadow } of this.plants) {
            if (shadow) {
                shadow.skew.x = -lean;
                shadow.scale.y = length;
            }
        }
    }

    private sparkle({ detail, time, light }: AnimationFrame) {
        this.glintGroup.visible = detail.glints && light > 0.5;

        if (!this.glintGroup.visible) {
            return;
        }

        this.glints.forEach((glint, index) => {
            const pulse = Math.sin(time * (0.6 + (index % 5) * 0.12) + index * 2.4);

            glint.alpha = pulse > 0.93 ? (pulse - 0.93) * 10 * light : 0;
        });
    }

    set opacity(value: number) {
        this.ground.alpha = value;

        if (this.rifts) {
            this.rifts.alpha = value;
        }

        for (const { sprite } of this.plants) {
            sprite.alpha = value;
        }

        for (const { sprite } of this.bands) {
            sprite.alpha = value;
        }
    }

    private destroyBands() {
        for (const { sprite, texture } of this.bands) {
            this.standing.remove(sprite);
            sprite.destroy();
            texture.destroy(true);
        }

        this.bands = [];
    }

    destroy() {
        this.previous?.destroy();
        this.previous = null;
        this.destroyBands();

        for (const { sprite } of this.plants) {
            this.standing.remove(sprite);
            sprite.destroy();
        }

        this.glintGroup.destroy({ children: true });
        this.shadowGroup.destroy({ children: true });

        this.rifts?.removeFromParent();
        this.rifts?.destroy({ texture: true, textureSource: true });

        this.ground.removeFromParent();
        this.ground.destroy({ texture: true, textureSource: true });
    }
}
