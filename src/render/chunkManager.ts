import { CHUNK_PX, type ChunkSketch } from "../world/chunk";
import { MAX_LIFT } from "../world/relief";
import { smooth } from "../world/math";
import { TILE } from "../world/worldgen";
import type { ChunkRequest, ChunkResponse } from "../worker/chunkWorker";
import type { TileArea } from "../settlement/tiles";
import type { World } from "../settlement/world";
import { ChunkView, paintedTexture } from "./chunkView";
import { RIFT_ONSET } from "./colorize";
import type { Detail } from "./detail";
import { Sprite, type Container } from "pixi.js";
import type { StandingLayer } from "./layers";

/** The part of the world on screen, in world pixels. */
export interface View {
    left: number;
    top: number;
    width: number;
    height: number;
}

/** What the picture is like just now, which the ground is made to match. */
export interface ChunkFrame {
    cameraX: number;
    cameraY: number;
    chaos: number;
    delta: number;
    time: number;
    /** The number of the frame, to tell what was seen lately. */
    count: number;
    detail: Detail;
}

/** The parts of the picture that chunks put things into. */
export interface ChunkLayers {
    ground: Container;
    water: Container;
    shadows: Container;
    standing: StandingLayer;
    rifts: { container: Container };
}

const MAX_CACHED_CHUNKS = 48;
const MAX_REPAINTS_PER_FRAME = 2;
const FADE_RATE = 5;
/** How far outside the view a chunk's plants may still reach into it. */
const OVERHANG = 90;
/** Sketches of ground that may be on order at once. */
const MAX_SKETCHES = 12;

/**
 * The ground under the view. Chunks are made in workers, first as a quick sketch and then in full,
 * and shown as they arrive, so that nothing is ever drawn on ground that is not there.
 */
export class ChunkManager {
    readonly chunks = new Map<string, ChunkView>();
    private pending = new Set<string>();
    /** Quick sketches of ground that stand in until the real chunk is made, by chunk. */
    private sketches = new Map<string, Sprite>();
    private sketching = new Set<string>();
    private sketcher: Worker;
    private workers: Worker[];
    private nextWorker = 0;
    /** The number of the latest frame drawn. */
    private latest = 0;
    private paintBuffer = new Uint8ClampedArray(CHUNK_PX * CHUNK_PX * 4);

    constructor(
        private world: World,
        private layers: () => ChunkLayers | null,
    ) {
        const workerCount = Math.min(6, Math.max(1, (navigator.hardwareConcurrency ?? 4) - 1));

        const startWorker = () => {
            const worker = new Worker(new URL("../worker/chunkWorker.ts", import.meta.url), {
                type: "module",
            });

            worker.onmessage = (event: MessageEvent<ChunkResponse>) => this.receive(event.data);

            return worker;
        };

        // A worker of its own for sketches, so that they never wait behind full chunks.
        this.sketcher = startWorker();
        this.workers = Array.from({ length: workerCount }, startWorker);
    }

    get size(): number {
        return this.chunks.size;
    }

    get waiting(): number {
        return this.pending.size;
    }

    /** Whether there is ground, sketched or made, at a spot of the world. */
    hasGround(x: number, y: number): boolean {
        const place = `${Math.floor(x / CHUNK_PX)},${Math.floor(y / CHUNK_PX)}`;

        // Painted ground counts even when its chunk is just off screen: something standing at the foot of the view
        // reaches up into it, and must not vanish because the ground under its feet is out of sight.
        const chunk = this.chunks.get(place);

        return (!!chunk && chunk.paintedKey !== "") || this.sketches.has(place);
    }

    /** How far the ground is raised at a pixel of the world: the height of mountains under what stands there. */
    liftAt(x: number, y: number): number {
        const column = Math.floor(x);
        const row = Math.floor(y);
        const cx = Math.floor(column / CHUNK_PX);
        const cy = Math.floor(row / CHUNK_PX);
        const chunk = this.chunks.get(`${cx},${cy}`);

        return chunk ? chunk.data.lift[(row - cy * CHUNK_PX) * CHUNK_PX + column - cx * CHUNK_PX]! : 0;
    }

    private request(cx: number, cy: number) {
        const { seed, season } = this.world;
        const key = `${cx},${cy},${season}`;
        const place = `${cx},${cy}`;

        // Ground never seen yet is sketched at once, so that nothing stands on bare background.
        if (
            !this.chunks.has(place) &&
            !this.sketches.has(place) &&
            !this.sketching.has(place) &&
            this.sketching.size < MAX_SKETCHES
        ) {
            this.sketching.add(place);
            this.sketcher.postMessage({
                seed,
                cx,
                cy,
                season,
                clearings: this.world.terrain.clearings,
                sketch: true,
            } satisfies ChunkRequest);
        }

        // Keep the queue short, so that chunks near the camera are never stuck behind old requests.
        if (this.pending.has(key) || this.pending.size >= this.workers.length * 2) {
            return;
        }

        this.pending.add(key);

        const message: ChunkRequest = { seed, cx, cy, season, clearings: this.world.terrain.clearings };

        this.workers[this.nextWorker++ % this.workers.length]!.postMessage(message);
    }

    /** Puts a sketch of some ground down, unless the real thing is already there. */
    private receiveSketch({ cx, cy, size, rgba }: ChunkSketch) {
        const place = `${cx},${cy}`;

        this.sketching.delete(place);

        const layers = this.layers();

        if (this.chunks.get(place)?.visible || this.sketches.has(place) || !layers) {
            return;
        }

        const picture = paintedTexture(size, size);

        picture.canvas.getContext("2d")!.putImageData(new ImageData(rgba, size, size), 0, 0);
        picture.texture.source.update();
        picture.texture.source.scaleMode = "linear";

        const sprite = new Sprite(picture.texture);

        sprite.position.set(cx * CHUNK_PX, cy * CHUNK_PX);
        sprite.scale.set(CHUNK_PX / size);
        layers.ground.addChildAt(sprite, 0);
        this.sketches.set(place, sprite);
    }

    private dropSketch(place: string) {
        this.sketches.get(place)?.destroy({ texture: true, textureSource: true });
        this.sketches.delete(place);
    }

    private receive(response: ChunkResponse) {
        if (response.seed !== this.world.seed) {
            return;
        }

        if ("sketch" in response) {
            this.receiveSketch(response.sketch);

            return;
        }

        const { seed, chunk } = { seed: response.seed, chunk: response.chunk };

        this.pending.delete(`${chunk.cx},${chunk.cy},${chunk.season}`);

        const layers = this.layers();

        if (seed !== this.world.seed || !layers) {
            return;
        }

        const key = `${chunk.cx},${chunk.cy}`;
        const { standing, shadows, water, ground } = layers;
        const view = new ChunkView(chunk, standing, shadows, water);
        const old = this.chunks.get(key) ?? null;

        // A chunk being replaced stays underneath while the new one fades in.
        old?.previous?.destroy();

        if (old) {
            old.previous = null;
        }

        view.previous = old;
        view.fade = old ? 0 : 0.3;
        view.lastSeen = this.latest;
        view.visible = false;
        ground.addChild(view.ground);

        if (view.rifts) {
            layers.rifts.container.addChild(view.rifts);
        }

        this.chunks.set(key, view);
    }

    /** Marks every chunk that shows part of a changed area of the grid. */
    invalidate({ tx, ty, width, height }: TileArea, plantsOnly: boolean) {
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

                if (!chunk) {
                    continue;
                }

                if (plantsOnly) {
                    chunk.plantsStale = true;
                } else {
                    chunk.stale = true;
                }
            }
        }
    }

    update(view: View, frame: ChunkFrame) {
        this.latest = frame.count;
        const { season } = this.world;
        const first = {
            x: Math.floor((view.left - OVERHANG) / CHUNK_PX),
            y: Math.floor((view.top - OVERHANG) / CHUNK_PX),
        };
        const last = {
            x: Math.floor((view.left + view.width + OVERHANG) / CHUNK_PX),
            y: Math.floor((view.top + view.height + OVERHANG) / CHUNK_PX),
        };
        const paintKey = frame.chaos < RIFT_ONSET ? "calm" : `rift-${Math.round(frame.chaos * 20)}`;
        const wanted: { cx: number; cy: number; distance: number }[] = [];
        const sky = this.world.sky;
        const { lean, length } = sky.shadow;

        let repaints = 0;

        for (let cy = first.y - 1; cy <= last.y + 1; cy++) {
            for (let cx = first.x - 1; cx <= last.x + 1; cx++) {
                const chunk = this.chunks.get(`${cx},${cy}`);

                if (!chunk || chunk.data.season !== season) {
                    const distance = Math.hypot(
                        (cx + 0.5) * CHUNK_PX - frame.cameraX,
                        (cy + 0.5) * CHUNK_PX - frame.cameraY,
                    );

                    wanted.push({ cx, cy, distance });
                }

                if (chunk) {
                    chunk.lastSeen = frame.count;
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
                    chunk.paint(this.world.settlement, frame.chaos, this.paintBuffer, paintKey);
                    repaints++;
                }
            }

            if (shown && chunk.plantsStale && !chunk.stale) {
                chunk.refreshPlants(this.world.settlement);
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
                chunk.fade = smooth(chunk.fade, 1, FADE_RATE, frame.delta);

                if (chunk.fade > 0.99) {
                    chunk.fade = 1;
                    chunk.previous?.destroy();
                    chunk.previous = null;
                }

                chunk.opacity = chunk.fade;
            }

            chunk.animate({
                detail: frame.detail,
                time: frame.time,
                count: frame.count,
                swayPhase: sky.swayPhase,
                wind: sky.now.wind,
                lean: lean * 0.9,
                length,
                light: sky.sunlight * (1 - sky.now.rain) * (1 - sky.now.cloud * 0.5),
                left: view.left - 40,
                right: view.left + view.width + 40,
                top: view.top - 20,
                bottom: view.top + view.height + OVERHANG + 40,
            });
        }

        // A sketch goes once the real ground has faded in over it, or when it is no longer near.
        for (const place of [...this.sketches.keys()]) {
            const [cx, cy] = place.split(",").map(Number) as [number, number];
            const real = this.chunks.get(place);
            const near = cx >= first.x - 2 && cx <= last.x + 2 && cy >= first.y - 2 && cy <= last.y + 2;

            if (!near || (real?.visible && real.fade >= 1 && !real.previous)) {
                this.dropSketch(place);
            }
        }

        this.layers()!.standing.cull(view.top - 20, view.top + view.height + MAX_LIFT + 60);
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

    destroy() {
        for (const worker of this.workers) {
            worker.terminate();
        }

        this.sketcher.terminate();

        for (const place of [...this.sketches.keys()]) {
            this.dropSketch(place);
        }

        for (const chunk of this.chunks.values()) {
            chunk.destroy();
        }

        this.chunks.clear();
    }
}
