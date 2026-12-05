import { Container, Graphics, RenderTexture, Sprite, type Renderer } from "pixi.js";
import type { Sky } from "../../atmosphere/sky";
import { effectTextures } from "./textures";

/** A light in world pixels. */
export interface Light {
    x: number;
    y: number;
    radius: number;
    color: number;
    /** 0 is steady; fires waver. */
    flicker: number;
}

/** Keeps a growable set of sprites that is refilled every frame. */
export class SpritePool {
    private sprites: Sprite[] = [];
    private used = 0;

    constructor(
        private parent: Container,
        private create: () => Sprite,
    ) {}

    next(): Sprite {
        let sprite = this.sprites[this.used];

        if (!sprite) {
            sprite = this.create();
            this.sprites.push(sprite);
            this.parent.addChild(sprite);
        }

        sprite.visible = true;
        this.used++;

        return sprite;
    }

    /** Hides whatever was not asked for since the last call. */
    finish() {
        for (let i = this.used; i < this.sprites.length; i++) {
            this.sprites[i]!.visible = false;
        }

        this.used = 0;
    }
}

function glowSprite() {
    const sprite = new Sprite(effectTextures().glow);

    sprite.anchor.set(0.5);
    sprite.blendMode = "add";

    return sprite;
}

/** The light map is soft, so it is painted at this share of the screen size. */
const RESOLUTION = 0.5;

/**
 * Day, night and lamplight. The ambient colour of the sky is painted into a light
 * map, lamps and fires are added on top, and the map is multiplied over the world.
 */
export class Lighting {
    /** Multiplied over the world, in screen space. */
    readonly overlay = new Sprite();
    /** A faint bright halo added around each source. Shares the world's transform. */
    readonly halos = new Container();

    private scene = new Container();
    private ambient = new Graphics();
    private lamps = new Container();
    /** Dynamic, so that the sprite showing it notices when it is resized with the window. */
    private target = RenderTexture.create({ width: 2, height: 2, scaleMode: "linear", dynamic: true });
    private lampPool = new SpritePool(this.lamps, glowSprite);
    private haloPool = new SpritePool(this.halos, glowSprite);

    constructor() {
        this.scene.addChild(this.ambient, this.lamps);
        this.overlay.texture = this.target;
        this.overlay.blendMode = "multiply";
    }

    update(
        renderer: Renderer,
        sky: Sky,
        lights: Light[],
        world: Container,
        width: number,
        height: number,
        time: number,
    ) {
        const [r, g, b] = sky.ambient;
        const brightness = (r + g + b) / 765;
        const night = Math.max(0, Math.min(1, (0.92 - brightness) / 0.45));

        // In plain daylight the map would change nothing, so it is skipped altogether.
        this.overlay.visible = brightness < 0.965;
        this.halos.visible = night > 0.02;

        if (!this.overlay.visible) {
            return;
        }

        const mapWidth = Math.ceil(width * RESOLUTION);
        const mapHeight = Math.ceil(height * RESOLUTION);

        if (this.target.width !== mapWidth || this.target.height !== mapHeight) {
            this.target.resize(mapWidth, mapHeight);
        }

        this.overlay.scale.set(1 / RESOLUTION);
        this.ambient
            .clear()
            .rect(0, 0, mapWidth, mapHeight)
            .fill({ color: (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b) });
        this.lamps.position.set(world.position.x * RESOLUTION, world.position.y * RESOLUTION);
        this.lamps.scale.set(world.scale.x * RESOLUTION, world.scale.y * RESOLUTION);
        this.halos.position.copyFrom(world.position);
        this.halos.scale.copyFrom(world.scale);

        if (night > 0.02) {
            lights.forEach((light, index) => {
                // A slow, slight breathing: fires should glow, not strobe.
                const waver =
                    1 +
                    light.flicker *
                        (Math.sin(time * 1.9 + index) * 0.022 + Math.sin(time * 3.3 + index * 7) * 0.012);
                const lamp = this.lampPool.next();
                const halo = this.haloPool.next();

                lamp.position.set(light.x, light.y);
                lamp.tint = light.color;
                lamp.alpha = night * 0.85;
                lamp.scale.set((light.radius * waver) / 32);
                halo.position.set(light.x, light.y);
                halo.tint = light.color;
                halo.alpha = night * 0.2;
                halo.scale.set((light.radius * waver * 0.3) / 32);
            });
        }

        this.lampPool.finish();
        this.haloPool.finish();
        renderer.render({ container: this.scene, target: this.target, clear: true });
    }

    destroy() {
        this.scene.destroy({ children: true });
        this.overlay.destroy();
        this.halos.destroy({ children: true });
        this.target.destroy(true);
    }
}
