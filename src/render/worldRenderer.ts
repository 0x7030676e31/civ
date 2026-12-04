import type { Season } from "../content/palette";
import { CHUNK_PX, type ChunkData } from "../world/chunk";
import { isTree, plantingAt, SPOT_HEIGHT, SPOT_WIDTH, type Planting } from "../world/vegetation";
import { mountainLift } from "../world/relief";
import { TILE, WorldGen, type Fields } from "../world/worldgen";
import type { ChunkRequest, ChunkResponse } from "../worker/chunkWorker";
import { paintPlant, PLANT_VARIANTS } from "./art/vegetation";
import { gridToCanvas } from "./canvasSprites";
import { applyChaos, RIFT_ONSET } from "./colorize";
import { DemoSettlement, type Drawable, type ToScreen } from "./demoSettlement";

interface CachedChunk {
    data: ChunkData;
    canvas: HTMLCanvasElement;
    /** Which chaos level the canvas was last painted with. */
    paintedKey: string;
    lastSeen: number;
}

export interface RenderSettings {
    seed: string;
    season: Season;
    chaos: number;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 5;
const MAX_CACHED_CHUNKS = 48;
const MAX_REPAINTS_PER_FRAME = 2;
const FILTER_INTERVAL_MS = 120;

/**
 * Canvas world renderer. Chunks are generated in workers, cached as canvases,
 * culled and drawn at integer zoom. Nothing here runs through React.
 */
export class WorldRenderer {
    camera = { x: 0, y: 0, zoom: 2 };
    /** Rolling figures for the debug readout. */
    stats = { fps: 60, chunks: 0, pending: 0 };

    private context: CanvasRenderingContext2D;
    private cache = new Map<string, CachedChunk>();
    private pending = new Set<string>();
    private workers: Worker[];
    private nextWorker = 0;
    private animationFrame = 0;
    private frame = 0;
    private lastTime = performance.now();
    private time = 0;
    private lastFilterAt = 0;
    private generator!: WorldGen;
    private village!: DemoSettlement;
    private paintBuffer = new Uint8ClampedArray(CHUNK_PX * CHUNK_PX * 4);
    private plantings = new Map<string, Planting | null>();
    private plantImages = new Map<string, HTMLCanvasElement>();
    private scratchFields = {} as Fields;

    constructor(
        private canvas: HTMLCanvasElement,
        private settings: RenderSettings,
    ) {
        this.context = canvas.getContext("2d", { alpha: false })!;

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
        this.settings.seed = seed;
        this.generator = new WorldGen(seed);
        this.village = new DemoSettlement(this.generator);
        this.cache.clear();
        this.pending.clear();
        this.plantings.clear();
        this.camera.x = this.village.center.x;
        this.camera.y = this.village.center.y;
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
            this.time += delta;
            this.stats.fps = this.stats.fps * 0.95 + (1 / Math.max(delta, 0.001)) * 0.05;
            this.village.update(delta);
            this.render(now);
        };

        this.animationFrame = requestAnimationFrame(loop);
    }

    destroy() {
        cancelAnimationFrame(this.animationFrame);

        for (const worker of this.workers) {
            worker.terminate();
        }
    }

    pan(dx: number, dy: number) {
        this.camera.x -= dx / this.camera.zoom;
        this.camera.y -= dy / this.camera.zoom;
    }

    zoomBy(direction: number) {
        this.camera.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.camera.zoom + direction));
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

        const message: ChunkRequest = { seed, cx, cy, season, clearings: this.village.clearings };

        this.workers[this.nextWorker++ % this.workers.length]!.postMessage(message);
    }

    private receive({ seed, chunk }: ChunkResponse) {
        this.pending.delete(`${chunk.cx},${chunk.cy},${chunk.season}`);

        if (seed !== this.settings.seed) {
            return;
        }

        const canvas = document.createElement("canvas");

        canvas.width = CHUNK_PX;
        canvas.height = CHUNK_PX;
        this.cache.set(`${chunk.cx},${chunk.cy}`, {
            data: chunk,
            canvas,
            paintedKey: "",
            lastSeen: this.frame,
        });
    }

    private repaint(cached: CachedChunk, key: string) {
        applyChaos(cached.data, this.settings.chaos, this.paintBuffer);
        cached.canvas
            .getContext("2d")!
            .putImageData(new ImageData(this.paintBuffer, CHUNK_PX, CHUNK_PX), 0, 0);
        cached.paintedKey = key;
    }

    private drawChunks(left: number, top: number, width: number, height: number, toScreen: ToScreen) {
        const { zoom } = this.camera;
        const { season, chaos } = this.settings;
        const first = { x: Math.floor(left / CHUNK_PX), y: Math.floor(top / CHUNK_PX) };
        const last = { x: Math.floor((left + width) / CHUNK_PX), y: Math.floor((top + height) / CHUNK_PX) };
        const paintKey = chaos < RIFT_ONSET ? "calm" : `rift-${Math.round(chaos * 20)}`;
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

                const visible = cx >= first.x && cx <= last.x && cy >= first.y && cy <= last.y;

                if (!visible) {
                    continue;
                }

                if (
                    cached.paintedKey !== paintKey &&
                    (repaints < MAX_REPAINTS_PER_FRAME || !cached.paintedKey)
                ) {
                    this.repaint(cached, paintKey);
                    repaints++;
                }

                const [x, y] = toScreen(cx * CHUNK_PX, cy * CHUNK_PX);

                this.context.drawImage(cached.canvas, x, y, CHUNK_PX * zoom, CHUNK_PX * zoom);
            }
        }

        wanted.sort((a, b) => a.distance - b.distance).forEach(({ cx, cy }) => this.request(cx, cy));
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

    private planting(column: number, row: number): Planting | null {
        const key = `${column},${row}`;
        let planting = this.plantings.get(key);

        if (planting === undefined) {
            planting = plantingAt(this.generator, column, row, this.village.clearings, this.scratchFields);

            // Only trees on level ground are tall enough, and simple enough, to redraw.
            if (planting) {
                const { elevation } = this.generator.fields(planting.x / TILE, planting.y / TILE);

                if (!isTree(planting.kind) || mountainLift(elevation) > 0) {
                    planting = null;
                }
            }

            this.plantings.set(key, planting);
        }

        return planting;
    }

    private plantImage(planting: Planting): HTMLCanvasElement {
        const key = `${planting.kind}:${planting.variant % PLANT_VARIANTS}:${this.settings.season}`;
        let image = this.plantImages.get(key);

        if (!image) {
            const { grid, remap } = paintPlant(
                planting.kind,
                planting.variant % PLANT_VARIANTS,
                this.settings.season,
            );

            image = gridToCanvas(grid, remap);
            this.plantImages.set(key, image);
        }

        return image;
    }

    private drawSprite(item: Drawable, toScreen: ToScreen) {
        const { zoom } = this.camera;
        const { image } = item;
        const [x, y] = toScreen(
            Math.round(item.x - image.width / 2),
            Math.round(item.footY - (item.altitude ?? 0) - image.height + 3),
        );
        const width = image.width * zoom;
        const height = image.height * zoom;

        if (item.flip) {
            this.context.save();
            this.context.translate(x + width, y);
            this.context.scale(-1, 1);
            this.context.drawImage(image, 0, 0, width, height);
            this.context.restore();
        } else {
            this.context.drawImage(image, x, y, width, height);
        }
    }

    /**
     * Trees are baked into the chunk pictures, beneath all sprites. To let something
     * walk behind a tree, the trees in front of it are redrawn, clipped to its box.
     */
    private redrawTreesInFront(item: Drawable, toScreen: ToScreen) {
        if (item.altitude) {
            return;
        }

        const halfWidth = item.image.width / 2;
        const top = item.footY - item.image.height;
        const firstRow = Math.floor(item.footY / SPOT_HEIGHT);
        const lastRow = Math.ceil((item.footY + 40) / SPOT_HEIGHT);
        const firstColumn = Math.floor((item.x - halfWidth - 18) / SPOT_WIDTH);
        const lastColumn = Math.ceil((item.x + halfWidth + 18) / SPOT_WIDTH);
        const trees: Planting[] = [];

        for (let row = firstRow; row <= lastRow; row++) {
            for (let column = firstColumn; column <= lastColumn; column++) {
                const planting = this.planting(column, row);

                if (planting && planting.y > item.footY) {
                    trees.push(planting);
                }
            }
        }

        if (!trees.length) {
            return;
        }

        const [x, y] = toScreen(item.x - halfWidth, top);
        const { zoom } = this.camera;

        this.context.save();
        this.context.beginPath();
        this.context.rect(x, y, item.image.width * zoom, (item.image.height + 3) * zoom);
        this.context.clip();

        for (const tree of trees) {
            const image = this.plantImage(tree);

            this.drawSprite({ image, x: tree.x, footY: tree.y + 1 }, toScreen);
        }

        this.context.restore();
    }

    private drawSprites(toScreen: ToScreen, left: number, top: number, width: number, height: number) {
        const visible = this.village
            .drawables(this.time, this.settings.season)
            .filter(
                (item) =>
                    item.x > left - 60 &&
                    item.x < left + width + 60 &&
                    item.footY > top - 20 &&
                    item.footY < top + height + 90,
            )
            // Airborne things are drawn last.
            .sort((a, b) => Number(!!a.altitude) - Number(!!b.altitude) || a.footY - b.footY);

        for (const item of visible) {
            this.drawSprite(item, toScreen);
            this.redrawTreesInFront(item, toScreen);
        }
    }

    // ───────────── frame ─────────────

    private render(now: number) {
        this.frame++;

        const { canvas, context, camera } = this;
        const screenWidth = canvas.clientWidth;
        const screenHeight = canvas.clientHeight;

        if (canvas.width !== screenWidth || canvas.height !== screenHeight) {
            canvas.width = screenWidth;
            canvas.height = screenHeight;
        }

        context.imageSmoothingEnabled = false;

        const { zoom } = camera;
        const { chaos } = this.settings;
        // The camera shakes in collapse.
        const shake = chaos > 0.85 ? (chaos - 0.85) * 40 : 0;
        const width = screenWidth / zoom;
        const height = screenHeight / zoom;
        const left = camera.x - width / 2 + ((Math.random() - 0.5) * shake) / zoom;
        const top = camera.y - height / 2 + ((Math.random() - 0.5) * shake) / zoom;
        const toScreen: ToScreen = (x, y) => [Math.round((x - left) * zoom), Math.round((y - top) * zoom)];

        context.fillStyle = "#2e1f2e";
        context.fillRect(0, 0, screenWidth, screenHeight);
        this.drawChunks(left, top, width, height, toScreen);
        this.evictChunks();
        this.village.drawGround(context, toScreen, zoom);
        this.drawSprites(toScreen, left, top, width, height);
        this.drawChaosEffects(now, screenWidth, screenHeight);
        this.stats.chunks = this.cache.size;
        this.stats.pending = this.pending.size;
    }

    /** Chaos made visible: slipping strips, corrupted blocks and drifting colour. */
    private drawChaosEffects(now: number, width: number, height: number) {
        const { chaos } = this.settings;
        const { zoom } = this.camera;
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
