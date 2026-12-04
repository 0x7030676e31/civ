import { Container, Sprite, TilingSprite, type Texture } from "pixi.js";
import type { Sky } from "../../atmosphere/sky";
import type { Season } from "../../content/palette";
import { hash01 } from "../../core/rng";
import { SpritePool } from "./lighting";
import { effectTextures } from "./textures";

export interface Frame {
    width: number;
    height: number;
    zoom: number;
    /** Top left of the view in world pixels. */
    left: number;
    top: number;
    time: number;
    season: Season;
}

const wrap = (value: number, size: number) => ((value % size) + size) % size;

function particle(texture: Texture) {
    return () => {
        const sprite = new Sprite(texture);

        sprite.anchor.set(0.5);

        return sprite;
    };
}

/**
 * Everything that moves in the air: cloud shadows, fog, rain, snow, drifting
 * leaves and fireflies. Particle positions are pure functions of time, so none of
 * them has to be remembered from frame to frame.
 */
export class WeatherEffects {
    /** Lies on the world, under the light map. */
    readonly shade: TilingSprite;
    /** In front of the light map. */
    readonly air = new Container();

    private fog: TilingSprite;
    private drops: SpritePool;
    private splashes: SpritePool;
    private flakes: SpritePool;
    private leaves: SpritePool;
    private fireflies: SpritePool;

    constructor() {
        const textures = effectTextures();

        const layer = () => {
            const container = new Container();

            this.air.addChild(container);

            return container;
        };

        this.shade = new TilingSprite({ texture: textures.clouds, width: 2, height: 2 });
        this.shade.tint = 0x182040;
        this.fog = new TilingSprite({ texture: textures.fog, width: 2, height: 2 });
        this.fog.tint = 0xd8e2ea;
        this.splashes = new SpritePool(layer(), particle(textures.glint));
        this.leaves = new SpritePool(layer(), particle(textures.leaf));
        this.air.addChild(this.fog);
        this.drops = new SpritePool(layer(), particle(textures.streak));
        this.flakes = new SpritePool(layer(), particle(textures.flake));
        this.fireflies = new SpritePool(layer(), particle(textures.glow));
    }

    update(sky: Sky, frame: Frame) {
        this.drift(sky, frame);
        this.rain(sky, frame);
        this.snow(sky, frame);
        this.foliage(sky, frame);
        this.glowflies(sky, frame);
    }

    private drift(sky: Sky, { width, height, zoom, left, top, time }: Frame) {
        const { cloud, fog, wind } = sky.now;

        this.shade.width = this.fog.width = width;
        this.shade.height = this.fog.height = height;
        this.shade.tileScale.set(zoom * 3.2);
        this.shade.tilePosition.set(-(left - time * (6 + wind * 22)) * zoom, -(top - time * 3) * zoom);
        this.shade.alpha = sky.sunlight * (0.13 + cloud * 0.17) * (1 - fog * 0.6);
        this.fog.tileScale.set(zoom * 1.7);
        this.fog.tilePosition.set(-(left * 1.1 - time * 9) * zoom, -(top * 1.1) * zoom);
        this.fog.alpha = fog * (0.25 + sky.sunlight * 0.45);
        this.fog.visible = fog > 0.02;
    }

    private rain(sky: Sky, { width, height, zoom, left, top, time }: Frame) {
        const strength = sky.now.rain;
        const count = Math.round((strength * width * height) / 2600);
        const slant = 0.12 + sky.now.wind * 0.3;
        const scale = Math.max(1, zoom * 0.8);

        for (let i = 0; i < count; i++) {
            const speed = 620 + hash01(i, 1, 5) * 260;
            const fall = hash01(i, 2, 5) * height + time * speed;
            const drop = this.drops.next();

            drop.position.set(
                wrap(hash01(i, 3, 5) * width + fall * slant - left * zoom, width),
                wrap(fall - top * zoom, height),
            );
            drop.rotation = -Math.atan(slant);
            drop.scale.set(scale);
            drop.tint = 0xbfd8f0;
            drop.alpha = 0.3 + hash01(i, 4, 5) * 0.35;
        }

        // Rings where drops land, fixed to the ground.
        for (let i = 0; i < count / 4; i++) {
            const life = time * 3 + hash01(i, 5, 6);
            const round = Math.floor(life);
            const splash = this.splashes.next();

            splash.position.set(
                wrap(hash01(i, round, 7) * width - left * zoom, width),
                wrap(hash01(i, round, 8) * height - top * zoom, height),
            );
            splash.scale.set(zoom * (0.4 + (life - round) * 0.9), zoom * 0.5);
            splash.tint = 0xcfe6f6;
            splash.alpha = 0.5 * (1 - (life - round));
        }

        this.drops.finish();
        this.splashes.finish();
    }

    private snow(sky: Sky, { width, height, zoom, left, top, time }: Frame) {
        const count = Math.round((sky.now.snow * width * height) / 2400);

        for (let i = 0; i < count; i++) {
            const depth = 0.5 + hash01(i, 1, 9) * 0.8;
            const fall = hash01(i, 2, 9) * height + time * 55 * depth;
            const sway = Math.sin(time * (0.8 + depth) + i) * 14;
            const flake = this.flakes.next();

            flake.position.set(
                wrap(hash01(i, 3, 9) * width + sway + time * sky.now.wind * 90 - left * zoom * depth, width),
                wrap(fall - top * zoom * depth, height),
            );
            flake.scale.set(depth * Math.max(1, zoom * 0.7));
            flake.alpha = 0.55 + depth * 0.3;
        }

        this.flakes.finish();
    }

    /** Falling leaves in autumn and blossom in spring, livelier in wind. */
    private foliage(sky: Sky, { width, height, zoom, left, top, time, season }: Frame) {
        const colours =
            season === "autumn"
                ? [0xdf8b37, 0xbf5b2f, 0xf2bc4c]
                : season === "spring"
                  ? [0xf1b4bd, 0xfcdfe1]
                  : [];
        const count = colours.length ? Math.round((width * height) / 52000) : 0;

        for (let i = 0; i < count; i++) {
            const travel = time * (18 + hash01(i, 1, 11) * 20 + sky.now.wind * 90) + hash01(i, 2, 11) * width;
            const fall = time * (16 + hash01(i, 3, 11) * 18) + hash01(i, 4, 11) * height;
            const leaf = this.leaves.next();

            leaf.position.set(
                wrap(travel + Math.sin(time * 2 + i) * 16 - left * zoom, width),
                wrap(fall + Math.cos(time * 1.6 + i * 2) * 9 - top * zoom, height),
            );
            leaf.scale.set(zoom * (0.8 + Math.abs(Math.sin(time * 3 + i)) * 0.4), zoom * 0.9);
            leaf.rotation = Math.sin(time * 2.4 + i) * 1.2;
            leaf.tint = colours[i % colours.length]!;
            leaf.alpha = 0.9;
        }

        this.leaves.finish();
    }

    private glowflies(sky: Sky, { width, height, zoom, left, top, time, season }: Frame) {
        const warm = season === "summer" || season === "spring";
        const dark = Math.max(0, 1 - sky.sunlight * 2) * (1 - sky.now.rain);
        const count = warm && dark > 0.05 ? Math.round((width * height) / 26000) : 0;
        const spanX = width / zoom + 80;
        const spanY = height / zoom + 80;

        for (let i = 0; i < count; i++) {
            const homeX = hash01(i, 1, 13) * spanX + Math.sin(time * 0.5 + i) * 22;
            const homeY = hash01(i, 2, 13) * spanY + Math.cos(time * 0.37 + i * 3) * 16;
            const fly = this.fireflies.next();

            fly.position.set((wrap(homeX - left, spanX) - 40) * zoom, (wrap(homeY - top, spanY) - 40) * zoom);
            fly.scale.set((zoom * 7) / 64);
            fly.tint = 0xe8ff8a;
            fly.blendMode = "add";
            fly.alpha = dark * Math.max(0, Math.sin(time * 1.8 + i * 5)) ** 2;
        }

        this.fireflies.finish();
    }

    destroy() {
        this.shade.destroy();
        this.air.destroy({ children: true });
    }
}
