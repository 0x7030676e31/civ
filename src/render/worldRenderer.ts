import type { Season } from "../content/palette";
import { openWorld, type World } from "../settlement/world";
import { tileOf, type Tile, type TileArea } from "../settlement/tiles";
import { CHUNK_PX, type ChunkData } from "../world/chunk";
import { smooth } from "../world/math";
import { mountainLift, MAX_LIFT } from "../world/relief";
import { TILE, type Fields } from "../world/worldgen";
import type { ChunkRequest, ChunkResponse } from "../worker/chunkWorker";
import { BuildTool, type ToScreen } from "./buildTool";
import { Camera } from "./camera";
import { applyChaos, RIFT_ONSET } from "./colorize";
import { composeChunk } from "./compose";
import { Occlusion } from "./occlusion";
import { buildScene, type Drawable } from "./scene";

interface CachedChunk {
    data: ChunkData;
    /** Ground, roads and vegetation as they currently are. */
    picture: Uint8ClampedArray;
    canvas: HTMLCanvasElement;
    /** The picture has to be put together again because the grid changed. */
    stale: boolean;
    /** Which chaos level the canvas was last painted with. */
    paintedKey: string;
    /** The picture being replaced, shown while the new one fades in. */
    previous: HTMLCanvasElement | null;
    fade: number;
    lastSeen: number;
}

export interface RenderSettings {
    seed: string;
    season: Season;
    chaos: number;
}

const MAX_CACHED_CHUNKS = 48;
const MAX_REPAINTS_PER_FRAME = 2;
const FILTER_INTERVAL_MS = 120;
const FADE_RATE = 7;
const CHAOS_RATE = 4;

/** The part of the world on screen, in world pixels. */
interface View {
    left: number;
    top: number;
    width: number;
    height: number;
}

/**
 * Canvas world renderer. Chunk ground is generated in workers, completed with
 * roads and vegetation here, cached, culled and drawn. Nothing runs through React.
 */
export class WorldRenderer {
    readonly camera = new Camera();
    readonly tool = new BuildTool(() => this.world);
    /** Rolling figures for the debug readout. */
    stats = { fps: 60, chunks: 0, pending: 0 };
    /** The cursor over the canvas, if it is there. */
    pointer: { x: number; y: number } | null = null;

    private context: CanvasRenderingContext2D;
    private cache = new Map<string, CachedChunk>();
    private pending = new Set<string>();
    private workers: Worker[];
    private nextWorker = 0;
    private animationFrame = 0;
    private frame = 0;
    private lastTime = performance.now();
    private time = 0;
    private delta = 0;
    private lastFilterAt = 0;
    private chaos: number;
    private world!: World;
    private unsubscribe = () => {};
    private paintBuffer = new Uint8ClampedArray(CHUNK_PX * CHUNK_PX * 4);
    private occlusion = new Occlusion();
    private fields = {} as Fields;

    constructor(
        private canvas: HTMLCanvasElement,
        private settings: RenderSettings,
    ) {
        this.context = canvas.getContext("2d", { alpha: false })!;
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
        this.unsubscribe = this.world.settlement.subscribe((area) => this.invalidate(area));
        this.cache.clear();
        this.pending.clear();
        this.tool.cancel();
        this.tool.leave();

        const { view, site } = this.world;

        this.camera.jumpTo(view?.x ?? site.tx * TILE, view?.y ?? site.ty * TILE, view?.zoom ?? 2);
    }

    private saveView() {
        if (this.world) {
            this.world.view = this.camera.destination;
        }
    }

    update(patch: Partial<RenderSettings>) {
        if (patch.seed !== undefined && patch.seed !== this.settings.seed) {
            this.loadSeed(patch.seed);
        }

        Object.assign(this.settings, patch);
    }

    start() {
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
            this.render(now);
        };

        this.animationFrame = requestAnimationFrame(loop);
    }

    destroy() {
        cancelAnimationFrame(this.animationFrame);
        this.saveView();
        this.unsubscribe();

        for (const worker of this.workers) {
            worker.terminate();
        }
    }

    // ───────────── picking ─────────────

    /** The ground tile under a point of the canvas, taking raised terrain into account. */
    tileAt(canvasX: number, canvasY: number): Tile {
        const { x, y, zoom } = this.camera;
        const worldX = x + (canvasX - this.canvas.clientWidth / 2) / zoom;
        const worldY = y + (canvasY - this.canvas.clientHeight / 2) / zoom;

        return tileOf(worldX, worldY + this.liftAt(worldX, worldY));
    }

    private liftAt = (x: number, y: number): number => {
        const column = Math.floor(x);
        const row = Math.floor(y);
        const cx = Math.floor(column / CHUNK_PX);
        const cy = Math.floor(row / CHUNK_PX);
        const cached = this.cache.get(`${cx},${cy}`);

        return cached ? cached.data.lift[(row - cy * CHUNK_PX) * CHUNK_PX + column - cx * CHUNK_PX]! : 0;
    };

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

    private receive({ seed, chunk }: ChunkResponse) {
        this.pending.delete(`${chunk.cx},${chunk.cy},${chunk.season}`);

        if (seed !== this.settings.seed) {
            return;
        }

        const key = `${chunk.cx},${chunk.cy}`;
        const canvas = document.createElement("canvas");

        canvas.width = CHUNK_PX;
        canvas.height = CHUNK_PX;
        this.cache.set(key, {
            data: chunk,
            picture: new Uint8ClampedArray(CHUNK_PX * CHUNK_PX * 4),
            canvas,
            stale: true,
            paintedKey: "",
            previous: this.cache.get(key)?.canvas ?? null,
            fade: 0,
            lastSeen: this.frame,
        });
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
                const cached = this.cache.get(`${cx},${cy}`);

                if (cached) {
                    cached.stale = true;
                }
            }
        }
    }

    private repaint(cached: CachedChunk, key: string) {
        if (cached.stale) {
            composeChunk(cached.data, this.world.settlement, cached.picture);
            cached.stale = false;
        }

        applyChaos(cached.data, cached.picture, this.chaos, this.paintBuffer);
        cached.canvas
            .getContext("2d")!
            .putImageData(new ImageData(this.paintBuffer, CHUNK_PX, CHUNK_PX), 0, 0);
        cached.paintedKey = key;
    }

    private drawChunks(view: View, toScreen: ToScreen) {
        const { season } = this.settings;
        const first = { x: Math.floor(view.left / CHUNK_PX), y: Math.floor(view.top / CHUNK_PX) };
        const last = {
            x: Math.floor((view.left + view.width) / CHUNK_PX),
            y: Math.floor((view.top + view.height) / CHUNK_PX),
        };
        const paintKey = this.chaos < RIFT_ONSET ? "calm" : `rift-${Math.round(this.chaos * 20)}`;
        const wanted: { cx: number; cy: number; distance: number }[] = [];

        let repaints = 0;

        for (let cy = first.y - 1; cy <= last.y + 1; cy++) {
            for (let cx = first.x - 1; cx <= last.x + 1; cx++) {
                const cached = this.cache.get(`${cx},${cy}`);

                // A chunk from the previous season stays on screen until its replacement arrives.
                if (!cached || cached.data.season !== season) {
                    const distance = Math.hypot(
                        (cx + 0.5) * CHUNK_PX - this.camera.x,
                        (cy + 0.5) * CHUNK_PX - this.camera.y,
                    );

                    wanted.push({ cx, cy, distance });
                }

                if (!cached) {
                    continue;
                }

                cached.lastSeen = this.frame;

                if (cx < first.x || cx > last.x || cy < first.y || cy > last.y) {
                    continue;
                }

                // Edits show at once; chaos repaints are spread over several frames.
                const edited = cached.stale && cached.paintedKey !== "";

                if (edited || (cached.paintedKey !== paintKey && repaints < MAX_REPAINTS_PER_FRAME)) {
                    this.repaint(cached, paintKey);
                    repaints++;
                }

                this.drawChunk(cached, toScreen);
            }
        }

        wanted.sort((a, b) => a.distance - b.distance).forEach(({ cx, cy }) => this.request(cx, cy));
    }

    private drawChunk(cached: CachedChunk, toScreen: ToScreen) {
        const { cx, cy } = cached.data;
        const [left, top] = toScreen(cx * CHUNK_PX, cy * CHUNK_PX);
        // Taking both edges from the same rounding leaves no seams at fractional zoom.
        const [right, bottom] = toScreen((cx + 1) * CHUNK_PX, (cy + 1) * CHUNK_PX);
        const draw = (canvas: HTMLCanvasElement) =>
            this.context.drawImage(canvas, left, top, right - left, bottom - top);

        if (cached.previous) {
            draw(cached.previous);
        }

        if (!cached.paintedKey) {
            return;
        }

        cached.fade = smooth(cached.fade, 1, FADE_RATE, this.delta);
        this.context.globalAlpha = cached.fade;
        draw(cached.canvas);
        this.context.globalAlpha = 1;

        if (cached.fade > 0.99) {
            cached.fade = 1;
            cached.previous = null;
        }
    }

    private evictChunks() {
        if (this.cache.size <= MAX_CACHED_CHUNKS) {
            return;
        }

        const oldest = [...this.cache.entries()].sort((a, b) => a[1].lastSeen - b[1].lastSeen);

        for (const [key] of oldest.slice(0, this.cache.size - MAX_CACHED_CHUNKS)) {
            this.cache.delete(key);
        }
    }

    // ───────────── sprites ─────────────

    private drawSprite(item: Drawable, toScreen: ToScreen, view: View, hideable: boolean) {
        const { image } = item;
        const lift = mountainLift(
            this.world.gen.fields(item.x / TILE, item.footY / TILE, this.fields).elevation,
        );
        const left = item.x - image.width / 2;
        const top = item.footY - lift - (item.altitude ?? 0) - image.height + 3;

        if (
            left > view.left + view.width ||
            left + image.width < view.left ||
            top > view.top + view.height ||
            top + image.height < view.top
        ) {
            return;
        }

        const placed = {
            image,
            left: Math.round(left),
            top: Math.round(top),
            footY: item.footY,
            flip: item.flip,
        };
        const picture = hideable
            ? this.occlusion.reveal(placed, this.world.settlement, this.settings.season, this.liftAt)
            : image;
        const [x, y] = toScreen(left, top);
        const { zoom } = this.camera;
        const width = Math.round(image.width * zoom);
        const height = Math.round(image.height * zoom);
        const context = this.context;

        context.globalAlpha = item.opacity ?? 1;

        // A picture with parts cut out has already been mirrored.
        if (item.flip && picture === image) {
            context.save();
            context.translate(x + width, y);
            context.scale(-1, 1);
            context.drawImage(picture, 0, 0, width, height);
            context.restore();
        } else {
            context.drawImage(picture, x, y, width, height);
        }

        context.globalAlpha = 1;
    }

    private drawScene(view: View, toScreen: ToScreen) {
        const scene = buildScene(this.world, this.time, this.settings.season);

        for (const item of scene.water) {
            this.drawSprite(item, toScreen, view, false);
        }

        for (const item of scene.ground.sort((a, b) => a.footY - b.footY)) {
            this.drawSprite(item, toScreen, view, true);
        }

        for (const item of scene.air) {
            this.drawSprite(item, toScreen, view, false);
        }
    }

    // ───────────── frame ─────────────

    private render(now: number) {
        this.frame++;

        const { canvas, context, camera, chaos } = this;
        const screenWidth = canvas.clientWidth;
        const screenHeight = canvas.clientHeight;

        if (canvas.width !== screenWidth || canvas.height !== screenHeight) {
            canvas.width = screenWidth;
            canvas.height = screenHeight;
        }

        context.imageSmoothingEnabled = false;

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
        const toScreen: ToScreen = (x, y) => [
            Math.round((x - view.left) * zoom),
            Math.round((y - view.top) * zoom),
        ];

        context.fillStyle = "#2e1f2e";
        context.fillRect(0, 0, screenWidth, screenHeight);
        this.drawChunks(view, toScreen);
        this.evictChunks();
        this.drawScene(view, toScreen);

        // The cursor tile is read every frame: the camera can move under a resting mouse.
        if (this.pointer) {
            this.tool.move(this.tileAt(this.pointer.x, this.pointer.y));
        }

        this.tool.draw(context, toScreen, zoom, this.time, this.delta);
        this.drawChaosEffects(now, screenWidth, screenHeight);
        this.stats.chunks = this.cache.size;
        this.stats.pending = this.pending.size;
    }

    /** Chaos made visible: slipping strips, corrupted blocks and drifting colour. */
    private drawChaosEffects(now: number, width: number, height: number) {
        const { chaos } = this;
        const zoom = Math.round(this.camera.zoom);
        const context = this.context;

        if (chaos > 0.25 && Math.random() < (chaos - 0.25) * 0.4) {
            const strips = 1 + Math.floor(Math.random() * chaos * 5);

            for (let i = 0; i < strips; i++) {
                const y = Math.floor(Math.random() * height);
                const stripHeight = Math.max(zoom, Math.floor(Math.random() * 10 * zoom));
                const shift = Math.round((Math.random() - 0.5) * chaos * 36) * zoom;

                context.drawImage(this.canvas, 0, y, width, stripHeight, shift, y, width, stripHeight);
            }
        }

        if (chaos > 0.7) {
            const blocks = Math.floor((chaos - 0.7) * 28 * Math.random());

            for (let i = 0; i < blocks; i++) {
                const size = zoom * (2 + Math.floor(Math.random() * 6));

                context.fillStyle = Math.random() < 0.6 ? "rgba(223,73,157,0.55)" : "rgba(61,33,84,0.7)";
                context.fillRect(
                    Math.random() * width,
                    Math.random() * height,
                    size * (1 + Math.floor(Math.random() * 4)),
                    size,
                );
            }
        }

        if (now - this.lastFilterAt < FILTER_INTERVAL_MS) {
            return;
        }

        this.lastFilterAt = now;

        if (chaos > 0.5) {
            const excess = chaos - 0.5;
            const hue = ((Math.random() - 0.5) * excess * 80).toFixed(1);

            this.canvas.style.filter = `hue-rotate(${hue}deg) saturate(${1 + excess * 0.7}) contrast(${1 + excess * 0.25})`;
        } else if (this.canvas.style.filter) {
            this.canvas.style.filter = "";
        }
    }
}
