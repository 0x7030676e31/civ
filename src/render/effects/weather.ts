import { Container, Sprite, TilingSprite, type Texture } from "pixi.js";
import type { Sky } from "../../atmosphere/sky";
import type { Season } from "../../content/palette";
import type { Detail } from "../detail";
import { hash01, hash3 } from "../../core/rng";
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
    detail: Detail;
}

const wrap = (value: number, size: number) => ((value % size) + size) % size;

/** A colour part of the way from one to another. */
function mix(from: number, to: number, amount: number): number {
    return [16, 8, 0].reduce((result, shift) => {
        const a = (from >> shift) & 255;
        const b = (to >> shift) & 255;

        return result | (Math.round(a + (b - a) * Math.min(1, Math.max(0, amount))) << shift);
    }, 0);
}

/**
 * Calls back for particles fixed to a grid over the world, covering the view. A
 * particle keeps its place in the world however the camera moves or zooms.
 */
function overWorld(
    { width, height, zoom, left, top, detail }: Frame,
    cell: number,
    perCell: number,
    visit: (roll: (salt: number) => number, originX: number, originY: number) => void,
) {
    const lastColumn = Math.floor((left + width / zoom) / cell) + 1;
    const lastRow = Math.floor((top + height / zoom) / cell) + 1;

    for (let row = Math.floor(top / cell) - 1; row <= lastRow; row++) {
        for (let column = Math.floor(left / cell) - 1; column <= lastColumn; column++) {
            // The fraction of a particle becomes the chance of one more.
            const count = Math.floor(perCell * detail.particles + hash01(column, row, 977));

            for (let i = 0; i < count; i++) {
                const id = hash3(column, row, i);

                visit((salt) => hash01(id, salt, 31), column * cell, row * cell);
            }
        }
    }
}

function particle(texture: Texture) {
    return () => {
        const sprite = new Sprite(texture);

        sprite.anchor.set(0.5);

        return sprite;
    };
}

/**
 * Everything that moves in the air: cloud shadows, fog, rain, snow, drifting
 * leaves and fireflies. All of it lives in world coordinates, and particle
 * positions are pure functions of time, so nothing is remembered between frames.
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

    private drift(sky: Sky, { width, height, zoom, left, top, time, detail }: Frame) {
        const { cloud, fog } = sky.now;

        this.shade.width = this.fog.width = width;
        this.shade.height = this.fog.height = height;
        this.shade.tileScale.set(zoom * 3.2);
        this.shade.tilePosition.set((time * 7 + sky.blown * 22 - left) * zoom, (time * 3 - top) * zoom);
        this.shade.alpha = sky.sunlight * (0.13 + cloud * 0.17) * (1 - fog * 0.6);
        this.fog.tileScale.set(zoom * 1.7);
        this.fog.tilePosition.set((time * 8 - left) * zoom, -top * zoom);
        this.fog.alpha = fog * (0.25 + sky.sunlight * 0.45);
        this.fog.visible = fog > 0.02;
        this.fog.tint = mix(0xd8e2ea, 0xb878d8, sky.now.violet);
        this.shade.visible = detail.cloudShadows && this.shade.alpha > 0.02;
    }

    private rain(sky: Sky, frame: Frame) {
        const { zoom, left, top, time } = frame;
        const { rain, wind } = sky.now;
        const cell = 96;
        const slant = Math.atan(0.12 + wind * 0.3);

        overWorld(frame, cell, rain * 10, (roll, originX, originY) => {
            const fall = roll(1) * cell + time * (300 + roll(2) * 130);
            const x = originX + wrap(roll(3) * cell + sky.blown * 110 + wrap(fall, cell) * 0.3 * wind, cell);
            const drop = this.drops.next();

            drop.position.set((x - left) * zoom, (originY + wrap(fall, cell) - top) * zoom);
            drop.rotation = -slant;
            drop.scale.set(zoom * 0.65);
            drop.tint = mix(0xbfd8f0, 0xe090ff, sky.now.violet);
            drop.alpha = 0.3 + roll(4) * 0.35;
        });

        // Rings where drops land.
        overWorld(frame, cell, rain * 0.8, (roll, originX, originY) => {
            const life = time * 2.4 + roll(5);
            const round = Math.floor(life);
            const splash = this.splashes.next();

            splash.position.set(
                (originX + hash01(round, 1, roll(6) * 1e6) * cell - left) * zoom,
                (originY + hash01(round, 2, roll(7) * 1e6) * cell - top) * zoom,
            );
            splash.scale.set(zoom * (0.4 + (life - round) * 0.8), zoom * 0.45);
            splash.tint = mix(0xcfe6f6, 0xe8a8ff, sky.now.violet);
            splash.alpha = 0.5 * (1 - (life - round));
        });

        this.drops.finish();
        this.splashes.finish();
    }

    private snow(sky: Sky, frame: Frame) {
        const { zoom, left, top, time } = frame;
        const cell = 96;

        const { snow, ash } = sky.now;

        // Ash falls like snow, only slower, dirtier and with the odd ember in it.
        overWorld(frame, cell, (snow + ash) * 8, (roll, originX, originY) => {
            const ashen = roll(7) * (snow + ash) < ash;
            const depth = 0.5 + roll(1) * 0.8;
            const fall = roll(2) * cell + time * (ashen ? 15 : 24) * depth;
            const sway = Math.sin(time * (0.5 + depth * 0.6) + roll(5) * 7) * 7;
            const x = originX + wrap(roll(3) * cell + sway + sky.blown * 38 * depth, cell);
            const flake = this.flakes.next();

            flake.position.set((x - left) * zoom, (originY + wrap(fall, cell) - top) * zoom);
            flake.scale.set(depth * zoom * 0.55);
            flake.alpha = 0.55 + depth * 0.3;
            flake.tint = !ashen ? 0xffffff : roll(8) > 0.94 ? 0xff9a50 : 0x5d5463;
        });

        this.flakes.finish();
    }

    /** Falling leaves in autumn and blossom in spring, livelier in wind. */
    private foliage(sky: Sky, frame: Frame) {
        const { zoom, left, top, time, season } = frame;
        const colours =
            season === "autumn"
                ? [0xdf8b37, 0xbf5b2f, 0xf2bc4c]
                : season === "spring"
                  ? [0xf1b4bd, 0xfcdfe1]
                  : [];
        const cell = 150;

        overWorld(frame, cell, colours.length ? 0.8 : 0, (roll, originX, originY) => {
            const phase = roll(5) * 7;
            const travel = roll(2) * cell + time * (7 + roll(1) * 8) + sky.blown * 36;
            const fall = roll(4) * cell + time * (7 + roll(3) * 8);
            const leaf = this.leaves.next();
            const x = originX + wrap(travel + Math.sin(time * 1.3 + phase) * 7, cell);
            const y = originY + wrap(fall + Math.cos(time * 1.1 + phase) * 4, cell);

            leaf.position.set((x - left) * zoom, (y - top) * zoom);
            leaf.scale.set(zoom * (0.7 + Math.abs(Math.sin(time * 2 + phase)) * 0.35), zoom * 0.75);
            leaf.rotation = Math.sin(time * 1.5 + phase) * 1.1;
            leaf.tint = colours[Math.floor(roll(6) * colours.length)]!;
            leaf.alpha = 0.9;
        });

        this.leaves.finish();
    }

    private glowflies(sky: Sky, frame: Frame) {
        const { zoom, left, top, time, season } = frame;
        const warm = season === "summer" || season === "spring";
        const dark = Math.max(0, 1 - sky.sunlight * 2) * (1 - sky.now.rain);
        const motes = sky.now.violet;
        const flies = warm && dark > 0.05 ? 1.1 : 0;

        // Flux in the air shows as drifting violet motes, by day as well as night.
        overWorld(frame, 150, Math.max(flies, motes * 2.2), (roll, originX, originY) => {
            const phase = roll(3) * 40;
            const x = originX + roll(1) * 150 + Math.sin(time * 0.35 + phase) * 18;
            const y = originY + roll(2) * 150 + Math.cos(time * 0.27 + phase * 3) * 13;
            const fly = this.fireflies.next();

            fly.position.set((x - left) * zoom, (y - top) * zoom);
            fly.scale.set((zoom * 7) / 64);
            const flux = roll(4) < motes;

            fly.tint = flux ? 0xe86ad8 : 0xe8ff8a;
            fly.blendMode = "add";
            fly.alpha = (flux ? 0.85 : flies ? dark : 0) * Math.max(0, Math.sin(time * 1.1 + phase * 5)) ** 2;
        });

        this.fireflies.finish();
    }

    destroy() {
        this.shade.destroy();
        this.air.destroy({ children: true });
    }
}
