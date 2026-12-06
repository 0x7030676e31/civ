import { WARD_REACH } from "../game/flux";
import { Container, Graphics, Sprite, type Application } from "pixi.js";
import type { TimeMode, WeatherMode } from "../atmosphere/sky";
import { DISTRICT } from "../chaos/heat";
import { reachOf } from "../chaos/outbreaks";
import type { Season } from "../content/palette";
import { saveGame, type World } from "../settlement/world";
import { tileKey, tileOf, type Tile, type TileArea } from "../settlement/tiles";
import { fluxHeld } from "../settlement/flux";
import { tileFrom, type Building } from "../settlement/settlement";
import { CHUNK_PX, type ChunkData } from "../world/chunk";
import { smooth } from "../world/math";
import { mountainLift, MAX_LIFT } from "../world/relief";
import { TILE, type Fields } from "../world/worldgen";
import type { ChunkRequest, ChunkResponse } from "../worker/chunkWorker";
import { arrowPixels, OUTWARD } from "./arrow";
import { BuildTool, type Preview } from "./buildTool";
import { Camera } from "./camera";
import { CloudLayer } from "./effects/cloud";
import { RiftLayer } from "./effects/rifts";
import { animationFrames } from "./canvasSprites";
import { ChunkView } from "./chunkView";
import { RIFT_ONSET } from "./colorize";
import {
    detailFor,
    QualityGovernor,
    type Detail,
    type Graphics as GraphicsChoices,
    type Quality,
} from "./detail";
import { cornerLift, groundMesh } from "./ground";
import { pulseOf } from "./pulse";
import { Lighting, SpritePool } from "./effects/lighting";
import { FILTER_ONSET, ScreenFilter } from "./effects/screenFilter";
import { effectTextures } from "./effects/textures";
import { WeatherEffects } from "./effects/weather";
import { StandingLayer } from "./layers";
import { buildingLights } from "./lights";
import { pixiApp } from "./pixiApp";
import { buildingPicture, buildScene, type Drawable } from "./scene";
import { covers, rimOf } from "./silhouette";
import { canvasTexture } from "./textures";

export interface RenderSettings {
    /** The season to show, or "auto" to follow the calendar. */
    season: Season | "auto";
    /** How fast the settlement's time runs: 0 is paused. */
    speed: number;
    /** The villager being looked at, and whether the camera keeps with them. */
    selected: number | null;
    /** The building being looked at, which is outlined. */
    building: number | null;
    /** The outbreak being looked at, whose reach is drawn. */
    outbreak: number | null;
    /** The beast being looked at, which is ringed. */
    beast: number | null;
    /** The old place being looked at. */
    site: string | null;
    follow: boolean;
    /** Whether every building shows its plaques and signs, not only the one looked at. */
    signs: boolean;
    /** Whether districts are tinted by their chaos. */
    heat: boolean;
    /** Overrides how chaotic things look; null follows the game. */
    chaos: number | null;
    time: TimeMode;
    weather: WeatherMode;
    quality: Quality;
    graphics: GraphicsChoices;
}

const MAX_CACHED_CHUNKS = 48;
const MAX_REPAINTS_PER_FRAME = 2;
const FADE_RATE = 5;
const CHAOS_RATE = 4;
/** Half the width of an old place's picture, and how far up it and its marker reach. */
const SITE_HALF = 23;
const SITE_HEIGHT = 56;
/** Tiles beyond sight of any building before the way back is offered. */
const STRAY_TILES = 30;
/** How far outside the view a chunk's plants may still reach into it. */
const OVERHANG = 90;
const AUTOSAVE_SECONDS = 5;
/** The longest step the rules are advanced by at once, so that nothing is skipped over at speed. */
const STEP = 0.05;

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
    const signs = new Container();
    const marks = new Graphics();
    const cloud = new CloudLayer();
    const rifts = new RiftLayer();
    const ghost = new Sprite();
    const chosen = new Sprite();
    const hovered = new Sprite();
    const pointer = new Graphics();
    const flat = new Container();
    const cast = new Container();

    shadows.addChild(cast);
    world.addChild(ground, rifts.container, water, flat, shadows, standing.container, air, cloud.container);
    const vignette = new Sprite(effectTextures().vignette);

    screen.addChild(world, weather.shade, lighting.overlay, lighting.halos, weather.air, vignette);
    overlay.addChild(marks, chosen, hovered, signs, ghost, pointer);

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
        signs,
        marks,
        cloud,
        rifts,
        ghost,
        chosen,
        hovered,
        pointer,
        lighting,
        weather,
        filter,
        vignette,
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
    readonly tool: BuildTool;
    /** Rolling figures for the debug readout. */
    stats = { fps: 60, chunks: 0, pending: 0 };
    /** The cursor over the view, if it is there. */
    pointer: { x: number; y: number } | null = null;

    private app: Application | null = null;
    private layers: Layers | null = null;
    private pools: { flat: SpritePool; cast: SpritePool; air: SpritePool; signs: SpritePool } | null = null;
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
    private unsubscribe = () => {};
    private unsaved = 0;
    private paintBuffer = new Uint8ClampedArray(CHUNK_PX * CHUNK_PX * 4);
    private fields = {} as Fields;
    private governor = new QualityGovernor();
    private detail: Detail = detailFor(2, "high");
    private lifts = new Map<number, number>();
    private abandoned = false;
    private destroyed = false;

    /** The building under the pointer, as of the last frame. */
    private pointed: number | null = null;

    constructor(
        private host: HTMLElement,
        readonly world: World,
        private settings: RenderSettings,
    ) {
        this.chaos = this.chaosTarget(settings, world);
        this.tool = new BuildTool(() => this.world);

        const workerCount = Math.min(6, Math.max(1, (navigator.hardwareConcurrency ?? 4) - 1));

        this.workers = Array.from({ length: workerCount }, () => {
            const worker = new Worker(new URL("../worker/chunkWorker.ts", import.meta.url), {
                type: "module",
            });

            worker.onmessage = (event: MessageEvent<ChunkResponse>) => this.receive(event.data);

            return worker;
        });

        this.applySettings();
        this.unsubscribe = world.settlement.subscribe((area, plantsOnly) =>
            this.invalidate(area, plantsOnly),
        );

        const { view, site } = world;

        this.camera.jumpTo(view?.x ?? site.tx * TILE, view?.y ?? site.ty * TILE, view?.zoom ?? 2);
    }

    /** How chaotic the picture should look. The game's early chaos is shown gently. */
    private chaosTarget(settings: RenderSettings, world: World): number {
        const strength = { full: 1, gentle: 0.5, off: 0 }[settings.graphics.chaosEffects];

        return (settings.chaos ?? (world.chaos.level / 100) * 0.8) * strength;
    }

    private applySettings() {
        const { time, weather, season } = this.settings;

        this.world.sky.timeMode = time;
        this.world.sky.weatherMode = weather;
        this.world.forcedSeason = season === "auto" ? null : season;
    }

    /** Stops this view from saving: its world has been given up for a new one. */
    abandon() {
        this.abandoned = true;
    }

    /** Remembers the camera and writes the game to browser storage. */
    save(): boolean {
        if (this.abandoned) {
            return false;
        }

        this.world.view = this.camera.destination;
        this.unsaved = 0;

        return saveGame(this.world);
    }

    private clearChunks() {
        for (const chunk of this.chunks.values()) {
            chunk.destroy();
        }

        this.chunks.clear();
    }

    update(patch: Partial<RenderSettings>) {
        Object.assign(this.settings, patch);
        this.applySettings();
    }

    /** Where a spot of the world lies in the view, in CSS pixels. */
    screenOf(worldX: number, worldY: number) {
        const { x, y, zoom } = this.camera;

        return {
            x: (worldX - x) * zoom + this.host.clientWidth / 2,
            y: (worldY - this.groundLift(worldX, worldY) - y) * zoom + this.host.clientHeight / 2,
        };
    }

    /** Leaps to a spot of the world. */
    jumpTo(x: number, y: number) {
        this.camera.jumpTo(x, y);
    }

    /** Frames a view and sets the camera drifting slowly, as on the home screen. */
    shot(x: number, y: number, zoom: number, dx: number, dy: number) {
        this.camera.jumpTo(x, y, zoom);
        this.camera.glide.x = dx;
        this.camera.glide.y = dy;
    }

    /** Moves the camera to a villager. */
    lookAt(id: number) {
        const villager = this.world.villagers.find((entry) => entry.id === id);

        if (villager) {
            this.camera.follow(villager.walker.x, villager.walker.y);
        }
    }

    /** The middle of the building closest to where the camera is, in world pixels. */
    private nearestBuilding() {
        let best: { x: number; y: number; distance: number } | null = null;

        for (const building of this.world.settlement.buildings.values()) {
            const x = (building.tx + building.width / 2) * TILE;
            const y = (building.ty + building.height / 2) * TILE;
            const distance = Math.hypot(x - this.camera.x, y - this.camera.y);

            if (!best || distance < best.distance) {
                best = { x, y, distance };
            }
        }

        return best;
    }

    /** How many tiles away the nearest building is, once the view has strayed well out of its sight. */
    stray(): number | null {
        const near = this.nearestBuilding();
        const seen = Math.hypot(this.host.clientWidth, this.host.clientHeight) / 2 / this.camera.zoom;

        return near && near.distance > seen + STRAY_TILES * TILE ? Math.round(near.distance / TILE) : null;
    }

    /** Goes back to the heart of the village. */
    goHome() {
        const [fire] = this.world.settlement.finished("campfire");
        const x = (fire ? fire.tx + fire.width / 2 : this.world.site.tx) * TILE;
        const y = (fire ? fire.ty + fire.height / 2 : this.world.site.ty) * TILE;

        // A long way is leapt: gliding across it would show nothing but ground still being made.
        if (Math.hypot(x - this.camera.x, y - this.camera.y) > 1500) {
            this.camera.jumpTo(x, y);
        } else {
            this.camera.follow(x, y);
        }
    }

    /** The villager drawn under a point of the view, if any. */
    villagerAt(viewX: number, viewY: number): number | null {
        const { x, y, zoom } = this.camera;
        const worldX = x + (viewX - this.host.clientWidth / 2) / zoom;
        const worldY = y + (viewY - this.host.clientHeight / 2) / zoom;
        let best: { id: number; distance: number } | null = null;

        for (const { id, walker, indoors } of this.world.villagers) {
            if (indoors) {
                continue;
            }

            const middle = walker.y - this.groundLift(walker.x, walker.y) - 9;
            const distance = Math.hypot(worldX - walker.x, (worldY - middle) * 0.7);

            if (distance < 11 && (!best || distance < best.distance)) {
                best = { id, distance };
            }
        }

        return best?.id ?? null;
    }

    /** The old place under a point of the view, if it is in sight. */
    siteAt(viewX: number, viewY: number): string | null {
        const { x, y, zoom } = this.camera;
        const worldX = x + (viewX - this.host.clientWidth / 2) / zoom;
        const worldY = y + (viewY - this.host.clientHeight / 2) / zoom;
        const found = this.world.sites.find((place) => {
            if (!this.world.fog.knows(place.tx, place.ty)) {
                return false;
            }

            const { x: centre, foot } = this.siteFoot(place);

            // The whole picture counts, and the marker bobbing over it.
            return Math.abs(worldX - centre) < SITE_HALF && worldY < foot + 4 && worldY > foot - SITE_HEIGHT;
        });

        return found?.id ?? null;
    }

    /** Where the foot of an old place is drawn, in world pixels as seen on screen. */
    private siteFoot({ tx, ty }: { tx: number; ty: number }) {
        const x = (tx + 0.5) * TILE;
        const y = (ty + 1) * TILE + 2;

        return { x, foot: y - this.groundLift(x, y) };
    }

    lookAtSite(id: string) {
        const place = this.world.sites.find((entry) => entry.id === id);

        if (place) {
            this.camera.follow((place.tx + 0.5) * TILE, (place.ty + 0.5) * TILE);
        }
    }

    /** The marked beast whose body lies under a point of the view. */
    beastAt(viewX: number, viewY: number): number | null {
        const { x, y, zoom } = this.camera;
        const worldX = x + (viewX - this.host.clientWidth / 2) / zoom;
        const worldY = y + (viewY - this.host.clientHeight / 2) / zoom;
        const found = this.world.wildlife.beasts.find(({ walker, species }) => {
            const size = species === "mammoth" ? 26 : 13;
            const middle = walker.y - this.groundLift(walker.x, walker.y) - size * 0.7;

            return Math.hypot((worldX - walker.x) * 0.85, worldY - middle) < size;
        });

        return found && this.world.fog.knows(found.walker.tile.tx, found.walker.tile.ty) ? found.id : null;
    }

    /** A ring on the ground under a beast. */
    private ringBeast(marks: Graphics, id: number, color: number, alpha: number) {
        const beast = this.world.wildlife.beasts.find((entry) => entry.id === id);

        if (beast) {
            const { x, y } = beast.walker;
            const wide = beast.species === "mammoth" ? 24 : 12;

            marks.ellipse(x, y + 2 - this.groundLift(x, y), wide, wide * 0.36);
            marks.stroke({ color, alpha, width: 1 });
        }
    }

    /** The outbreak whose heart lies under a point of the view. */
    outbreakAt(viewX: number, viewY: number): number | null {
        const { x, y, zoom } = this.camera;
        const worldX = x + (viewX - this.host.clientWidth / 2) / zoom;
        const worldY = y + (viewY - this.host.clientHeight / 2) / zoom;
        const found = this.world.chaos.outbreaks.list.find((outbreak) => {
            const centreX = (outbreak.tx + 0.5) * TILE;
            const centreY = (outbreak.ty + 0.5) * TILE - this.groundLift(centreX, outbreak.ty * TILE) - 8;

            return Math.hypot(worldX - centreX, worldY - centreY) < 26;
        });

        return found?.id ?? null;
    }

    lookAtOutbreak(id: number) {
        const outbreak = this.world.chaos.outbreaks.find(id);

        if (outbreak) {
            this.camera.follow((outbreak.tx + 0.5) * TILE, (outbreak.ty + 0.5) * TILE);
        }
    }

    /** Where the picture of a building stands on screen, in world pixels. */
    private standingPicture(building: Building, held: Map<number, number>) {
        const { image, x, footY } = buildingPicture(building, this.time, held);

        return {
            image,
            left: x - image.width / 2,
            top: footY - this.groundLift(x, footY) - image.height + 3,
            foot: footY,
        };
    }

    /**
     * The building under a point of the view: the frontmost one actually drawn
     * there, or failing that the one whose ground is pointed at.
     */
    buildingAt(viewX: number, viewY: number): number | null {
        const { x, y, zoom } = this.camera;
        const worldX = x + (viewX - this.host.clientWidth / 2) / zoom;
        const worldY = y + (viewY - this.host.clientHeight / 2) / zoom;
        const held = fluxHeld(this.world);
        let front: { id: number; foot: number } | null = null;

        for (const building of this.world.settlement.buildings.values()) {
            // Far off pictures are not worth looking into.
            if (
                Math.abs(worldX - (building.tx + building.width / 2) * TILE) > 80 ||
                Math.abs(worldY - (building.ty + building.height) * TILE) > 200
            ) {
                continue;
            }

            const { image, left, top, foot } = this.standingPicture(building, held);

            if ((!front || foot > front.foot) && covers(image, worldX - left, worldY - top)) {
                front = { id: building.id, foot };
            }
        }

        if (front) {
            return front.id;
        }

        const tile = this.tileAt(viewX, viewY);

        return this.world.settlement.buildingAt(tile.tx, tile.ty)?.id ?? null;
    }

    /** Draws a rim around a building's own shape, over anything standing in front of it. */
    private rimBuilding(sprite: Sprite, id: number | null, color: string, alpha: number) {
        const building = id === null ? undefined : this.world.settlement.buildings.get(id);

        sprite.visible = !!building;

        if (building) {
            const { image, left, top } = this.standingPicture(building, fluxHeld(this.world));

            sprite.texture = canvasTexture(rimOf(image, color));
            sprite.position.set(left - 1, top - 1);
            sprite.alpha = alpha;
        }
    }

    private advance(delta: number) {
        const { speed } = this.settings;

        // The wild comes alive around whatever is being looked at.
        this.world.focus = tileOf(this.camera.x, this.camera.y);

        for (let left = delta * speed; left > 0; left -= STEP) {
            this.world.update(Math.min(STEP, left));
        }

        const followed = this.settings.follow
            ? this.world.villagers.find((villager) => villager.id === this.settings.selected)
            : undefined;

        if (followed) {
            this.camera.follow(followed.walker.x, followed.walker.y);
        }

        this.unsaved += delta;

        if (this.unsaved > AUTOSAVE_SECONDS) {
            this.save();
        }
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
            signs: new SpritePool(this.layers.signs, plainSprite),
        };
        app.stage.removeChildren();
        app.stage.addChild(this.layers.screen, this.layers.overlay);
        this.host.prepend(app.canvas);
        this.lastTime = performance.now();

        const loop = (now: number) => {
            this.animationFrame = requestAnimationFrame(loop);

            const limit = this.settings.graphics.frameLimit;

            // A frame that comes too soon after the last is let pass.
            if (limit !== "none" && now - this.lastTime < 1000 / Number(limit) - 2) {
                return;
            }

            const delta = Math.max(0, Math.min(0.1, (now - this.lastTime) / 1000));

            this.lastTime = now;
            this.delta = delta;
            this.time += delta;
            this.stats.fps = smooth(this.stats.fps, 1 / Math.max(delta, 0.001), 3, delta);
            this.chaos = smooth(this.chaos, this.chaosTarget(this.settings, this.world), CHAOS_RATE, delta);
            this.advance(delta);
            this.camera.update(delta);
            this.render();
        };

        this.animationFrame = requestAnimationFrame(loop);
    }

    destroy() {
        this.destroyed = true;
        cancelAnimationFrame(this.animationFrame);
        this.world.view = this.camera.destination;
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
            this.layers.rifts.destroy();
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

        const raised = tileOf(worldX, worldY + this.liftAt(worldX, worldY));

        // Under cloud nothing is seen to rise, so the pointer takes the ground as level.
        return this.world.fog.knows(raised.tx, raised.ty) ? raised : tileOf(worldX, worldY);
    }

    private liftAt(x: number, y: number): number {
        const column = Math.floor(x);
        const row = Math.floor(y);
        const cx = Math.floor(column / CHUNK_PX);
        const cy = Math.floor(row / CHUNK_PX);
        const chunk = this.chunks.get(`${cx},${cy}`);

        return chunk ? chunk.data.lift[(row - cy * CHUNK_PX) * CHUNK_PX + column - cx * CHUNK_PX]! : 0;
    }

    /** How high the ground stands under a sprite, remembered for each small patch of ground. */
    private groundLift(x: number, y: number): number {
        const column = Math.round(x / 4);
        const row = Math.round(y / 4);
        const key = row * 1_000_003 + column;
        let lift = this.lifts.get(key);

        if (lift === undefined) {
            lift = mountainLift(
                this.world.gen.fields((column * 4) / TILE, (row * 4) / TILE, this.fields).elevation,
            );

            if (this.lifts.size > 20000) {
                this.lifts.clear();
            }

            this.lifts.set(key, lift);
        }

        return lift;
    }

    // ───────────── chunks ─────────────

    private request(cx: number, cy: number) {
        const { seed, season } = this.world;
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

        if (seed !== this.world.seed || !this.layers) {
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

        if (view.rifts) {
            this.layers.rifts.container.addChild(view.rifts);
        }

        this.chunks.set(key, view);
    }

    /** Marks every chunk that shows part of a changed area of the grid. */
    private invalidate({ tx, ty, width, height }: TileArea, plantsOnly: boolean) {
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

    private updateChunks(view: View) {
        const { season } = this.world;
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
                chunk.fade = smooth(chunk.fade, 1, FADE_RATE, this.delta);

                if (chunk.fade > 0.99) {
                    chunk.fade = 1;
                    chunk.previous?.destroy();
                    chunk.previous = null;
                }

                chunk.opacity = chunk.fade;
            }

            chunk.animate({
                detail: this.detail,
                time: this.time,
                count: this.frame,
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

        this.layers!.standing.cull(view.top - 20, view.top + view.height + MAX_LIFT + 60);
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
        const scale = item.scale ?? 1;
        // Anything enlarged grows about the middle of its foot.
        const grownLeft = left - (image.width * (scale - 1)) / 2;

        sprite.scale.set(item.flip ? -scale : scale, scale);
        sprite.position.set(
            item.flip ? grownLeft + image.width * scale : grownLeft,
            top - image.height * (scale - 1),
        );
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
        const { kind } = this.tool.tool;
        const scene = buildScene(this.world, this.time, this.settings.selected, {
            all: this.settings.signs,
            roads: kind === "build" || kind === "road" || kind === "foundation",
            lit: [this.settings.building, this.pointed],
        });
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

        for (const item of scene.signs.filter(onScreen)) {
            this.place(pools.signs.next(), item, this.groundLift(item.x, item.footY));
        }

        pools.signs.finish();
        pools.flat.finish();
        pools.cast.finish();
        pools.air.finish();
        layers.shadows.alpha = this.world.sky.shadow.strength;
    }

    /** Tints each district by how much chaos gathers in it. */
    private drawHeat(marks: Graphics, view: View) {
        const size = DISTRICT * TILE;

        for (const { column, row, heat } of this.world.chaos.heat.districts) {
            const x = column * size;
            const y = row * size;

            if (
                Math.abs(heat) < 0.05 ||
                x > view.left + view.width ||
                x + size < view.left ||
                y > view.top + view.height ||
                y + size < view.top
            ) {
                continue;
            }

            const color = heat > 0 ? 0xdf499d : 0x74c2bd;

            marks.rect(x + 1, y + 1, size - 2, size - 2).fill({ color, alpha: 0.08 + Math.abs(heat) * 0.34 });
        }
    }

    /** Shows how far out building may go: the ground beyond is shaded and its edge drawn. */
    private drawReach(marks: Graphics, view: View) {
        const first = { tx: Math.floor(view.left / TILE) - 1, ty: Math.floor(view.top / TILE) - 1 };
        const columns = Math.ceil(view.width / TILE) + 3;
        // Raised ground shows further up the screen than it lies, so rows well below the view count too.
        const rows = Math.ceil(view.height / TILE) + 2 + Math.ceil(MAX_LIFT / TILE) * 2;
        const mesh = groundMesh(first, columns, rows, (tx, ty) => cornerLift(this.world, tx, ty));
        const reaches = this.world.reachTest();
        const inside = Array.from({ length: columns * rows }, (_, index) =>
            reaches({
                tx: first.tx + (index % columns),
                ty: first.ty + Math.floor(index / columns),
                width: 1,
                height: 1,
            }),
        );
        const shade = { color: 0x1a1020, alpha: 0.3 };
        const flat = (column: number, row: number) => mesh.y(column, row) === (first.ty + row) * TILE;

        for (let row = 0; row < rows; row++) {
            const top = (first.ty + row) * TILE;
            let run = 0;

            for (let column = 0; column <= columns; column++) {
                const out = column < columns && !inside[row * columns + column];
                const level =
                    out &&
                    flat(column, row) &&
                    flat(column + 1, row) &&
                    flat(column, row + 1) &&
                    flat(column + 1, row + 1);

                if (level) {
                    run++;
                    continue;
                }

                // Level ground is shaded a whole stretch at a time.
                if (run) {
                    marks.rect((first.tx + column - run) * TILE, top, run * TILE, TILE).fill(shade);
                    run = 0;
                }

                if (out) {
                    const left = (first.tx + column) * TILE;

                    marks
                        .poly([
                            left,
                            mesh.y(column, row),
                            left + TILE,
                            mesh.y(column + 1, row),
                            left + TILE,
                            mesh.y(column + 1, row + 1),
                            left,
                            mesh.y(column, row + 1),
                        ])
                        .fill(shade);
                }
            }
        }

        let edges = 0;

        const edge = (column: number, row: number, toColumn: number, toRow: number) => {
            if (!mesh.hidden(column, row) || !mesh.hidden(toColumn, toRow)) {
                marks.moveTo((first.tx + column) * TILE, mesh.y(column, row));
                marks.lineTo((first.tx + toColumn) * TILE, mesh.y(toColumn, toRow));
                edges++;
            }
        };

        for (let row = 0; row < rows - 1; row++) {
            for (let column = 0; column < columns - 1; column++) {
                const here = inside[row * columns + column];

                if (here !== inside[row * columns + column + 1]) {
                    edge(column + 1, row, column + 1, row + 1);
                }

                if (here !== inside[(row + 1) * columns + column]) {
                    edge(column, row + 1, column + 1, row + 1);
                }
            }
        }

        if (edges) {
            marks.stroke({ color: 0xfbd975, alpha: 0.8, width: 1 });
        }
    }

    /**
     * Marks the front of the building in hand: a bright line along that side and an
     * arrow on the doorstep, drawn over the picture so that no roof hides it.
     */
    private drawFront(front: NonNullable<Preview["front"]>) {
        const { pointer } = this.layers!;
        const { edge, facing, x, y } = front;

        for (const [color, width] of [
            [0x2a1c2e, 3.5],
            [0xfbd975, 1.5],
        ] as const) {
            pointer.moveTo(edge[0]!, edge[1]!);

            for (let i = 2; i < edge.length; i += 2) {
                pointer.lineTo(edge[i]!, edge[i + 1]!);
            }

            pointer.stroke({ color, width });
        }

        const bob = Math.round(Math.sin(this.time * 5) + 1);
        const pixels = arrowPixels(facing).map(([dx, dy]) => {
            const [outX, outY] = OUTWARD[facing];

            return [Math.round(x) + dx + outX * bob, Math.round(y) + dy + outY * bob] as const;
        });

        for (const [px, py] of pixels) {
            pointer.rect(px - 1, py - 1, 3, 3);
        }

        pointer.fill(0x2a1c2e);

        for (const [px, py] of pixels) {
            pointer.rect(px, py, 1, 1);
        }

        pointer.fill(0xfbd975);
    }

    /** The ring a ward stone holds rifts outside of, centred on its tile. */
    private ringWard(marks: Graphics, tx: number, ty: number, alpha: number) {
        const x = (tx + 0.5) * TILE;
        const y = (ty + 0.5) * TILE - this.groundLift(x, ty * TILE);
        const radius = WARD_REACH * TILE;
        const dashes = 48;

        for (let i = 0; i < dashes; i += 2) {
            const turn = this.time * 0.04;
            const from = (i / dashes) * Math.PI * 2 + turn;
            const to = ((i + 1) / dashes) * Math.PI * 2 + turn;

            marks.moveTo(x + Math.cos(from) * radius, y + Math.sin(from) * radius);
            marks.lineTo(x + Math.cos(to) * radius, y + Math.sin(to) * radius);
        }

        marks.stroke({ color: 0xc7ece4, alpha, width: 1 });
    }

    /** Wards show their reach faintly always, and clearly when looked at or being placed. */
    private drawWards(marks: Graphics, view: View) {
        const placing = this.tool.tool.kind === "build" && this.tool.tool.type === "ward-stone";

        for (const ward of this.world.settlement.finished("ward-stone")) {
            const chosen = this.settings.building === ward.id;
            const near =
                Math.abs((ward.tx + 0.5) * TILE - view.left - view.width / 2) < view.width &&
                Math.abs((ward.ty + 0.5) * TILE - view.top - view.height / 2) < view.height;

            if (near && (!ward.dark || chosen)) {
                this.ringWard(marks, ward.tx, ward.ty, chosen || placing ? 0.75 : 0.22);
            }
        }
    }

    /** Rings spreading from each outbreak with its beat. */
    private drawRipples(marks: Graphics, view: View) {
        const colours = {
            leak: 0xe86ad8,
            blight: 0x9a90a0,
            whispers: 0x9fd0ff,
            embers: 0xff9a4a,
            timepocket: 0xe8f2ff,
            bloom: 0xfbd975,
            hollow: 0xc868d8,
            echo: 0x8fe0d8,
            silence: 0x5a5868,
        };

        for (const outbreak of this.world.chaos.outbreaks.active) {
            const x = (outbreak.tx + 0.5) * TILE;
            const y = (outbreak.ty + 0.5) * TILE;

            if (
                Math.abs(x - view.left - view.width / 2) > view.width ||
                Math.abs(y - view.top) > view.height * 2
            ) {
                continue;
            }

            const { intensity, phase } = pulseOf(this.world, outbreak);
            const radius = reachOf(outbreak) * TILE * (0.3 + phase * (0.6 + intensity * 0.1));
            const alpha = (1 - phase) ** 2 * Math.min(0.32, intensity * 0.22);

            marks.ellipse(x, y - this.groundLift(x, y), radius, radius * 0.8);
            marks.stroke({
                color: colours[outbreak.kind as keyof typeof colours],
                alpha,
                width: 1,
            });
        }
    }

    /** A ring about the foot of an old place. */
    private ringSite(marks: Graphics, id: string, alpha: number) {
        const place = this.world.sites.find((entry) => entry.id === id);

        if (place) {
            const { x, foot } = this.siteFoot(place);
            const swell = Math.sin(this.time * 3) * 1.2;

            marks.ellipse(x, foot - 7, SITE_HALF + 3 + swell, 14 + swell * 0.6);
            marks.stroke({ color: 0xfbd975, alpha, width: 1.5 });
        }
    }

    /**
     * Shows that whatever lies under the pointer can be clicked: a faint mark about
     * it and a pointing hand.
     */
    private drawHover(marks: Graphics) {
        let clickable = false;
        let pointed: number | null = null;

        if (this.pointer && !this.tool.active) {
            const { x, y } = this.pointer;
            const person = this.villagerAt(x, y);
            const outbreak = person === null ? this.outbreakAt(x, y) : null;
            const beast = person === null && outbreak === null ? this.beastAt(x, y) : null;
            const clear = person === null && outbreak === null && beast === null;
            const site = clear ? this.siteAt(x, y) : null;
            const building = clear && site === null ? this.buildingAt(x, y) : null;

            clickable = [person, outbreak, beast, site, building].some((found) => found !== null);

            if (person !== null) {
                const villager = this.world.villagers.find((entry) => entry.id === person)!;
                const { walker } = villager;

                marks.ellipse(walker.x, walker.y + 3 - this.groundLift(walker.x, walker.y), 9, 4);
                marks.stroke({ color: 0xf8f2e6, alpha: 0.8, width: 1 });
            } else if (beast !== null) {
                this.ringBeast(marks, beast, 0xf8f2e6, 0.8);
            } else if (site !== null) {
                this.ringSite(marks, site, 0.6);
            }

            pointed = person === null && beast === null && site === null ? building : null;
        }

        this.pointed = pointed;

        // The remove tool works by the tile, so it rims whatever stands on that one.
        if (this.pointer && this.tool.tool.kind === "demolish") {
            const { tx, ty } = this.tileAt(this.pointer.x, this.pointer.y);

            this.rimBuilding(
                this.layers!.hovered,
                this.world.settlement.buildingAt(tx, ty)?.id ?? null,
                "#ff8a7a",
                1,
            );
        } else {
            this.rimBuilding(this.layers!.hovered, pointed, "#f8f2e6", 0.9);
        }

        const cursor = clickable ? "pointer" : "";

        if (this.host.style.cursor !== cursor) {
            this.host.style.cursor = cursor;
        }
    }

    /** Shows ordered roads, floors and clearings, and outlines the building looked at. */
    private drawOrders(marks: Graphics, view: View) {
        const { settlement } = this.world;

        const box = ({ tx, ty, width, height }: TileArea) => {
            const left = tx * TILE;
            const top = ty * TILE - this.groundLift(left + 8, ty * TILE + 8);
            const visible =
                left < view.left + view.width &&
                left + width * TILE > view.left &&
                top < view.top + view.height &&
                top + height * TILE > view.top;

            return visible ? { left, top, width: width * TILE, height: height * TILE } : null;
        };

        const tile = (key: number, color: number, alpha: number) => {
            const at = box({ ...tileFrom(key), width: 1, height: 1 });

            if (at) {
                marks.rect(at.left + 1.5, at.top + 1.5, at.width - 3, at.height - 3).fill({ color, alpha });
                marks.rect(at.left + 1.5, at.top + 1.5, at.width - 3, at.height - 3);
                marks.stroke({ color, alpha: alpha * 2.4, width: 1 });
            }
        };

        for (const [key, { kind }] of settlement.plans) {
            tile(key, kind === "road" ? 0xfbd975 : kind === "floor" ? 0xc7ece4 : 0xdc5046, 0.2);
        }

        for (const key of settlement.marked) {
            tile(key, 0xe27c40, 0.14);
        }

        for (const { tx, ty, ordered } of this.world.beasts.growths) {
            if (ordered) {
                tile(tileKey(tx, ty), 0xe27c40, 0.14);
            }
        }

        if (this.tool.tool.kind === "build") {
            this.drawReach(marks, view);
        }

        this.drawWards(marks, view);
        this.drawRipples(marks, view);

        if (this.settings.beast !== null) {
            this.ringBeast(marks, this.settings.beast, 0xfbd975, 0.95);
        }

        const trouble =
            this.settings.outbreak === null
                ? undefined
                : this.world.chaos.outbreaks.find(this.settings.outbreak);

        if (trouble) {
            const x = (trouble.tx + 0.5) * TILE;
            const y = (trouble.ty + 0.5) * TILE - this.groundLift(x, trouble.ty * TILE);

            marks.ellipse(x, y, reachOf(trouble) * TILE, reachOf(trouble) * TILE * 0.8);
            marks.stroke({ color: 0xff7ac8, alpha: 0.75, width: 1.5 });
        }

        this.rimBuilding(this.layers!.chosen, this.settings.building, "#fbd975", 1);
    }

    private drawPreview(preview: Preview | null, view: View) {
        const { overlay, marks, ghost, pointer } = this.layers!;
        const { zoom } = this.camera;

        overlay.position.set(Math.round(-view.left * zoom), Math.round(-view.top * zoom));
        overlay.scale.set(zoom);
        marks.clear();
        pointer.clear();
        ghost.visible = false;

        if (this.settings.heat) {
            this.drawHeat(marks, view);
        }

        this.drawOrders(marks, view);
        this.drawHover(marks);

        if (this.settings.site !== null) {
            this.ringSite(marks, this.settings.site, 0.95);
        }

        if (!preview) {
            return;
        }

        for (const { corners, color, alpha } of preview.fills) {
            marks.poly(corners).fill({ color, alpha });
        }

        for (const { x, y, alpha } of preview.dots) {
            marks.rect(x - 0.5, y - 0.5, 1, 1).fill({ color: 0xf8f2e6, alpha });
        }

        if (preview.ghost?.type === "ward-stone") {
            const { x, footY } = preview.ghost;

            this.ringWard(marks, Math.floor(x / TILE), Math.floor((footY - 1) / TILE), 0.75);
        }

        if (preview.ghost) {
            const { type, facing } = preview.ghost;
            const image = animationFrames(type, "idle", facing === "s" ? undefined : facing)[0]!;

            ghost.visible = true;
            ghost.texture = canvasTexture(image);
            ghost.position.set(
                preview.ghost.x - image.width / 2,
                preview.ghost.footY - preview.ghost.lift - image.height + 3,
            );
            ghost.alpha = preview.ghost.alpha;
        }

        if (preview.front) {
            this.drawFront(preview.front);
        }

        if (preview.around) {
            pointer.poly(preview.around).stroke({ color: 0x2a1c2e, width: 3.5 });
            pointer.poly(preview.around).stroke({ color: 0xfbd975, width: 1.5 });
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

        const { zoom } = camera;

        const { graphics, quality } = this.settings;

        this.detail = detailFor(
            zoom,
            this.governor.level(quality, this.stats.fps, this.delta, graphics.frameLimit),
            graphics,
        );

        const { resolution } = this.detail;

        if (
            Math.abs(app.screen.width - screenWidth) >= 1 / resolution ||
            Math.abs(app.screen.height - screenHeight) >= 1 / resolution ||
            app.renderer.resolution !== resolution
        ) {
            app.renderer.resize(screenWidth, screenHeight, resolution);
        }

        // The camera shakes in collapse.
        const shake =
            chaos > 0.85 && this.settings.graphics.chaosEffects === "full" ? (chaos - 0.85) * 40 : 0;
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
        layers.cloud.update(this.world.fog, view, this.time);
        layers.rifts.update(this.chaos, this.delta);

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
            season: this.world.season,
            detail: this.detail,
        });
        layers.lighting.update(
            app.renderer,
            sky,
            buildingLights(this.world, view, (x, y) => this.groundLift(x, y)),
            layers.world,
            screenWidth,
            screenHeight,
            this.time,
        );

        // The full screen filter costs a whole extra pass, so it is only on while chaos shows.
        if (chaos > FILTER_ONSET !== !!layers.screen.filters?.length) {
            layers.screen.filters = chaos > FILTER_ONSET ? [layers.filter.filter] : [];
        }

        layers.filter.update(this.time, chaos);
        layers.vignette.setSize(screenWidth, screenHeight);
        layers.vignette.alpha = 0.28 + chaos * 0.2;
        app.render();

        this.stats.chunks = this.chunks.size;
        this.stats.pending = this.pending.size;
    }
}
