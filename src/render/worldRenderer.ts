import { Container, Graphics, Sprite, type Application } from "pixi.js";
import type { TimeMode, WeatherMode } from "../atmosphere/sky";
import type { Season } from "../content/palette";
import { openWorld, type World } from "../settlement/world";
import { tileOf, type Tile, type TileArea } from "../settlement/tiles";
import { CHUNK_PX, type ChunkData } from "../world/chunk";
import { smooth } from "../world/math";
import { mountainLift, MAX_LIFT } from "../world/relief";
import { TILE, type Fields } from "../world/worldgen";
import type { ChunkRequest, ChunkResponse } from "../worker/chunkWorker";
import { BuildTool, type Preview } from "./buildTool";
import { Camera } from "./camera";
import { animationFrames } from "./canvasSprites";
import { ChunkView } from "./chunkView";
import { RIFT_ONSET } from "./colorize";
import { Lighting, SpritePool } from "./effects/lighting";
import { ScreenFilter } from "./effects/screenFilter";
import { WeatherEffects } from "./effects/weather";
import { StandingLayer } from "./layers";
import { buildingLights } from "./lights";
import { pixiApp } from "./pixiApp";
import { buildScene, type Drawable } from "./scene";
import { canvasTexture } from "./textures";

export interface RenderSettings {
    seed: string;
    season: Season;
    chaos: number;
    time: TimeMode;
    weather: WeatherMode;
}

const MAX_CACHED_CHUNKS = 48;
const MAX_REPAINTS_PER_FRAME = 2;
const FADE_RATE = 5;
const CHAOS_RATE = 4;
/** How far outside the view a chunk's plants may still reach into it. */
const OVERHANG = 90;

/** The part of the world on screen, in world pixels. */
interface View {
    left: number;
    top: number;
    width: number;
    height: number;
}

/** The layers of the picture, from the ground up. */
function createLayers() {
    const lighting = new Lighting();
    const weather = new WeatherEffects();
    const filter = new ScreenFilter();
    const screen = new Container();
    const world = new Container();
    const ground = new Container();
    const water = new Container();
    const shadows = new Container();
    const standing = new StandingLayer();
    const air = new Container();
    const overlay = new Container();
    const marks = new Graphics();
    const ghost = new Sprite();
    const flat = new Container();
    const cast = new Container();

    shadows.addChild(cast);
    world.addChild(ground, water, flat, shadows, standing.container, air);
    screen.addChild(world, weather.shade, lighting.overlay, lighting.halos, weather.air);
    screen.filters = [filter.filter];
    overlay.addChild(marks, ghost);

    return {
        screen,
        world,
        ground,
        water,
        flat,
        shadows,
        cast,
        standing,
        air,
        overlay,
        marks,
        ghost,
        lighting,
        weather,
        filter,
    };
}

type Layers = ReturnType<typeof createLayers>;

function plainSprite() {
    return new Sprite();
}

/**
 * The world on screen. Chunk ground is generated in workers; everything is drawn
 * with WebGL through PixiJS. Nothing here runs through React.
 */
export class WorldRenderer {
    readonly camera = new Camera();
    readonly tool = new BuildTool(() => this.world);
    /** Rolling figures for the debug readout. */
    stats = { fps: 60, chunks: 0, pending: 0, clock: "", weather: "" };
    /** The cursor over the view, if it is there. */
    pointer: { x: number; y: number } | null = null;

    private app: Application | null = null;
    private layers: Layers | null = null;
    private pools: { flat: SpritePool; cast: SpritePool; air: SpritePool } | null = null;
    private movers: Sprite[] = [];
    private chunks = new Map<string, ChunkView>();
    private pending = new Set<string>();
    private workers: Worker[];
    private nextWorker = 0;
    private animationFrame = 0;
    private frame = 0;
    private lastTime = performance.now();
    private time = 0;
    private delta = 0;
    private chaos: number;
    private world!: World;
    private unsubscribe = () => {};
    private paintBuffer = new Uint8ClampedArray(CHUNK_PX * CHUNK_PX * 4);
    private fields = {} as Fields;
    private destroyed = false;

    constructor(
        private host: HTMLElement,
        private settings: RenderSettings,
    ) {
        this.chaos = settings.chaos;

        const workerCount = Math.min(6, Math.max(1, (navigator.hardwareConcurrency ?? 4) - 1));

        this.workers = Array.from({ length: workerCount }, () => {
            const worker = new Worker(new URL("../worker/chunkWorker.ts", import.meta.url), {
                type: "module",
            });

            worker.onmessage = (event: MessageEvent<ChunkResponse>) => this.receive(event.data);

            return worker;
        });

        this.loadSeed(settings.seed);
    }

    private loadSeed(seed: string) {
        this.saveView();
        this.unsubscribe();
        this.settings.seed = seed;
        this.world = openWorld(seed);
        this.applySky();
        this.unsubscribe = this.world.settlement.subscribe((area) => this.invalidate(area));
        this.clearChunks();
        this.pending.clear();
        this.tool.cancel();
        this.tool.leave();

        const { view, site } = this.world;

        this.camera.jumpTo(view?.x ?? site.tx * TILE, view?.y ?? site.ty * TILE, view?.zoom ?? 2);
    }

    private applySky() {
        this.world.sky.timeMode = this.settings.time;
        this.world.sky.weatherMode = this.settings.weather;
    }

    private saveView() {
        if (this.world) {
            this.world.view = this.camera.destination;
        }
    }

    private clearChunks() {
        for (const chunk of this.chunks.values()) {
            chunk.destroy();
        }

        this.chunks.clear();
    }

    update(patch: Partial<RenderSettings>) {
        const reseed = patch.seed !== undefined && patch.seed !== this.settings.seed;

        Object.assign(this.settings, patch, reseed ? { seed: this.settings.seed } : {});

        if (reseed) {
            this.loadSeed(patch.seed!);
        }

        this.applySky();
    }

    async start() {
        const app = await pixiApp();

        if (this.destroyed) {
            return;
        }

        this.app = app;
        this.layers = createLayers();
        this.pools = {
            flat: new SpritePool(this.layers.flat, plainSprite),
            cast: new SpritePool(this.layers.cast, plainSprite),
            air: new SpritePool(this.layers.air, plainSprite),
        };
        app.stage.removeChildren();
        app.stage.addChild(this.layers.screen, this.layers.overlay);
        this.host.prepend(app.canvas);
        this.lastTime = performance.now();

        const loop = (now: number) => {
            this.animationFrame = requestAnimationFrame(loop);

            const delta = Math.max(0, Math.min(0.1, (now - this.lastTime) / 1000));

            this.lastTime = now;
            this.delta = delta;
            this.time += delta;
            this.stats.fps = smooth(this.stats.fps, 1 / Math.max(delta, 0.001), 3, delta);
            this.chaos = smooth(this.chaos, this.settings.chaos, CHAOS_RATE, delta);
            this.camera.update(delta);
            this.world.update(delta);
            this.world.sky.update(delta, this.settings.season);
            this.render();
        };

        this.animationFrame = requestAnimationFrame(loop);
    }

    destroy() {
        this.destroyed = true;
        cancelAnimationFrame(this.animationFrame);
        this.saveView();
        this.unsubscribe();

        for (const worker of this.workers) {
            worker.terminate();
        }

        this.clearChunks();

        if (this.layers && this.app) {
            this.app.stage.removeChildren();
            this.layers.standing.clear();
            this.layers.lighting.destroy();
            this.layers.weather.destroy();
            this.layers.screen.destroy({ children: true });
            this.layers.overlay.destroy({ children: true });
            this.app.canvas.remove();
        }
    }

    // ───────────── picking ─────────────

    /** The ground tile under a point of the view, taking raised terrain into account. */
    tileAt(viewX: number, viewY: number): Tile {
        const { x, y, zoom } = this.camera;
        const worldX = x + (viewX - this.host.clientWidth / 2) / zoom;
        const worldY = y + (viewY - this.host.clientHeight / 2) / zoom;

        return tileOf(worldX, worldY + this.liftAt(worldX, worldY));
    }

    private liftAt(x: number, y: number): number {
        const column = Math.floor(x);
        const row = Math.floor(y);
        const cx = Math.floor(column / CHUNK_PX);
        const cy = Math.floor(row / CHUNK_PX);
        const chunk = this.chunks.get(`${cx},${cy}`);

        return chunk ? chunk.data.lift[(row - cy * CHUNK_PX) * CHUNK_PX + column - cx * CHUNK_PX]! : 0;
    }

    private groundLift(x: number, y: number): number {
        return mountainLift(this.world.gen.fields(x / TILE, y / TILE, this.fields).elevation);
    }

    // ───────────── chunks ─────────────

    private request(cx: number, cy: number) {
        const { seed, season } = this.settings;
        const key = `${cx},${cy},${season}`;

        // Keep the queue short, so that chunks near the camera are never stuck behind old requests.
        if (this.pending.has(key) || this.pending.size >= this.workers.length * 2) {
            return;
        }

        this.pending.add(key);

        const message: ChunkRequest = { seed, cx, cy, season, clearings: this.world.terrain.clearings };

        this.workers[this.nextWorker++ % this.workers.length]!.postMessage(message);
    }

    private receive({ seed, chunk }: { seed: string; chunk: ChunkData }) {
        this.pending.delete(`${chunk.cx},${chunk.cy},${chunk.season}`);

        if (seed !== this.settings.seed || !this.layers) {
            return;
        }

        const key = `${chunk.cx},${chunk.cy}`;
        const { standing, shadows, water, ground } = this.layers;
        const view = new ChunkView(chunk, standing, shadows, water);
        const old = this.chunks.get(key) ?? null;

        // A chunk being replaced stays underneath while the new one fades in.
        old?.previous?.destroy();

        if (old) {
            old.previous = null;
        }

        view.previous = old;
        view.fade = old ? 0 : 0.3;
        view.lastSeen = this.frame;
        view.visible = false;
        ground.addChild(view.ground);
        this.chunks.set(key, view);
    }

    /** Marks every chunk that shows part of a changed area of the grid. */
    private invalidate({ tx, ty, width, height }: TileArea) {
        const margin = 3 * TILE;
        const first = {
            x: Math.floor((tx * TILE - margin) / CHUNK_PX),
            y: Math.floor((ty * TILE - margin - MAX_LIFT) / CHUNK_PX),
        };
        const last = {
            x: Math.floor(((tx + width) * TILE + margin) / CHUNK_PX),
            y: Math.floor(((ty + height) * TILE + margin) / CHUNK_PX),
        };

        for (let cy = first.y; cy <= last.y; cy++) {
            for (let cx = first.x; cx <= last.x; cx++) {
                const chunk = this.chunks.get(`${cx},${cy}`);

                if (chunk) {
                    chunk.stale = true;
                }
            }
        }
    }

    private updateChunks(view: View) {
        const { season } = this.settings;
        const first = {
            x: Math.floor((view.left - OVERHANG) / CHUNK_PX),
            y: Math.floor((view.top - OVERHANG) / CHUNK_PX),
        };
        const last = {
            x: Math.floor((view.left + view.width + OVERHANG) / CHUNK_PX),
            y: Math.floor((view.top + view.height + OVERHANG) / CHUNK_PX),
        };
        const paintKey = this.chaos < RIFT_ONSET ? "calm" : `rift-${Math.round(this.chaos * 20)}`;
        const wanted: { cx: number; cy: number; distance: number }[] = [];
        const sky = this.world.sky;
        const { lean, length } = sky.shadow;

        let repaints = 0;

        for (let cy = first.y - 1; cy <= last.y + 1; cy++) {
            for (let cx = first.x - 1; cx <= last.x + 1; cx++) {
                const chunk = this.chunks.get(`${cx},${cy}`);

                if (!chunk || chunk.data.season !== season) {
                    const distance = Math.hypot(
                        (cx + 0.5) * CHUNK_PX - this.camera.x,
                        (cy + 0.5) * CHUNK_PX - this.camera.y,
                    );

                    wanted.push({ cx, cy, distance });
                }

                if (chunk) {
                    chunk.lastSeen = this.frame;
                }
            }
        }

        for (const chunk of this.chunks.values()) {
            const { cx, cy } = chunk.data;
            const shown = cx >= first.x && cx <= last.x && cy >= first.y && cy <= last.y;

            if (shown) {
                // Edits show at once; first paints and chaos repaints are spread over several frames.
                const edited = chunk.stale && chunk.paintedKey !== "";

                if (edited || (chunk.paintedKey !== paintKey && repaints < MAX_REPAINTS_PER_FRAME)) {
                    chunk.paint(this.world.settlement, this.chaos, this.paintBuffer, paintKey);
                    repaints++;
                }
            }

            const ready = shown && chunk.paintedKey !== "";

            chunk.visible = ready;

            if (chunk.previous) {
                chunk.previous.visible = shown;
            }

            if (!ready) {
                continue;
            }

            if (chunk.fade < 1) {
                chunk.fade = smooth(chunk.fade, 1, FADE_RATE, this.delta);

                if (chunk.fade > 0.99) {
                    chunk.fade = 1;
                    chunk.previous?.destroy();
                    chunk.previous = null;
                }

                chunk.opacity = chunk.fade;
            }

            chunk.shadowLength = length;
            chunk.animate(this.time, sky.swayPhase, sky.now.wind, lean * 0.9, 0.25 + sky.sunlight * 0.75);
        }

        wanted.sort((a, b) => a.distance - b.distance).forEach(({ cx, cy }) => this.request(cx, cy));
        this.evictChunks();
    }

    private evictChunks() {
        if (this.chunks.size <= MAX_CACHED_CHUNKS) {
            return;
        }

        const oldest = [...this.chunks.entries()].sort((a, b) => a[1].lastSeen - b[1].lastSeen);

        for (const [key, chunk] of oldest.slice(0, this.chunks.size - MAX_CACHED_CHUNKS)) {
            chunk.destroy();
            this.chunks.delete(key);
        }
    }

    // ───────────── sprites ─────────────

    private place(sprite: Sprite, item: Drawable, lift: number) {
        const { image } = item;
        const left = Math.round(item.x - image.width / 2);
        const top = Math.round(item.footY - lift - (item.altitude ?? 0) - image.height + 3);

        sprite.texture = canvasTexture(image);
        sprite.scale.x = item.flip ? -1 : 1;
        sprite.position.set(item.flip ? left + image.width : left, top);
        sprite.alpha = item.opacity ?? 1;
    }

    private castShadow(item: Drawable, lift: number) {
        const { lean, length } = this.world.sky.shadow;
        const shadow = this.pools!.cast.next();
        const { image } = item;

        shadow.texture = canvasTexture(image);
        shadow.anchor.set(0.5, (image.height - 4) / image.height);
        shadow.tint = 0x000000;
        shadow.position.set(item.x, item.footY - lift);
        shadow.scale.set(item.flip ? -1 : 1, length);
        shadow.skew.x = -lean * 0.9;
    }

    private drawScene(view: View) {
        const layers = this.layers!;
        const pools = this.pools!;
        const scene = buildScene(this.world, this.time, this.settings.season);
        const onScreen = (item: Drawable) =>
            item.x > view.left - 80 &&
            item.x < view.left + view.width + 80 &&
            item.footY > view.top - 40 &&
            item.footY < view.top + view.height + 140;

        let movers = 0;

        for (const item of scene.water.filter(onScreen)) {
            this.place(pools.flat.next(), item, this.groundLift(item.x, item.footY));
        }

        for (const item of scene.ground.filter(onScreen)) {
            const lift = this.groundLift(item.x, item.footY);
            let sprite = this.movers[movers];

            if (!sprite) {
                sprite = new Sprite();
                this.movers.push(sprite);
                layers.standing.container.addChild(sprite);
            }

            movers++;
            sprite.visible = true;
            this.place(sprite, item, lift);
            sprite.zIndex = item.footY;

            if (!item.flat) {
                this.castShadow(item, lift);
            }
        }

        for (let i = movers; i < this.movers.length; i++) {
            this.movers[i]!.visible = false;
        }

        for (const item of scene.air.filter(onScreen)) {
            this.place(pools.air.next(), item, this.groundLift(item.x, item.footY));
        }

        pools.flat.finish();
        pools.cast.finish();
        pools.air.finish();
        layers.shadows.alpha = this.world.sky.shadow.strength;
    }

    private drawPreview(preview: Preview | null, view: View) {
        const { overlay, marks, ghost } = this.layers!;
        const { zoom } = this.camera;

        overlay.position.set(Math.round(-view.left * zoom), Math.round(-view.top * zoom));
        overlay.scale.set(zoom);
        marks.clear();
        ghost.visible = false;

        if (!preview) {
            return;
        }

        for (const { x, y, width, height, color, alpha } of preview.fills) {
            marks.rect(x, y, width, height).fill({ color, alpha });
        }

        for (const { x, y, alpha } of preview.dots) {
            marks.rect(x - 0.5, y - 0.5, 1, 1).fill({ color: 0xf8f2e6, alpha });
        }

        if (preview.ghost) {
            const image = animationFrames(preview.ghost.type)[0]!;

            ghost.visible = true;
            ghost.texture = canvasTexture(image);
            ghost.position.set(preview.ghost.x - image.width / 2, preview.ghost.footY - image.height + 3);
            ghost.alpha = preview.ghost.alpha;
        }
    }

    // ───────────── frame ─────────────

    private render() {
        this.frame++;

        const { camera, chaos } = this;
        const app = this.app!;
        const layers = this.layers!;
        const screenWidth = Math.max(1, this.host.clientWidth);
        const screenHeight = Math.max(1, this.host.clientHeight);

        if (app.renderer.width !== screenWidth || app.renderer.height !== screenHeight) {
            app.renderer.resize(screenWidth, screenHeight);
        }

        const { zoom } = camera;
        // The camera shakes in collapse.
        const shake = chaos > 0.85 ? (chaos - 0.85) * 40 : 0;
        const width = screenWidth / zoom;
        const height = screenHeight / zoom;
        const view: View = {
            left: camera.x - width / 2 + ((Math.random() - 0.5) * shake) / zoom,
            top: camera.y - height / 2 + ((Math.random() - 0.5) * shake) / zoom,
            width,
            height,
        };

        layers.world.position.set(Math.round(-view.left * zoom), Math.round(-view.top * zoom));
        layers.world.scale.set(zoom);
        layers.screen.filterArea = app.screen;

        this.updateChunks(view);
        this.drawScene(view);

        // The cursor tile is read every frame: the camera can move under a resting mouse.
        if (this.pointer) {
            this.tool.move(this.tileAt(this.pointer.x, this.pointer.y));
        }

        this.drawPreview(this.tool.preview(this.time, this.delta), view);

        const sky = this.world.sky;

        layers.weather.update(sky, {
            width: screenWidth,
            height: screenHeight,
            zoom,
            left: view.left,
            top: view.top,
            time: this.time,
            season: this.settings.season,
        });
        layers.lighting.update(
            app.renderer,
            sky,
            buildingLights(this.world, view),
            layers.world,
            screenWidth,
            screenHeight,
            this.time,
        );
        layers.filter.update(this.time, chaos);
        app.render();

        this.stats.chunks = this.chunks.size;
        this.stats.pending = this.pending.size;
        this.stats.clock = sky.clock;
        this.stats.weather = sky.kind;
    }
}
