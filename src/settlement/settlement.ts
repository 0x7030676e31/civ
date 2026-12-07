import type { CropKind } from "../game/crops";
import { FLOOR_BEDS, rulesFor, type Cost, type Resource, type SurfaceKind } from "../game/resources";
import { getSpriteDef } from "../render/sprites";
import { isTree } from "../world/vegetation";
import { TILE } from "../world/worldgen";
import type { TerrainMap } from "./terrainMap";
import { tileKey, tileOf, type Tile, type TileArea } from "./tiles";

/** The state of a building that is still being put up. */
export interface Site {
    need: Cost;
    delivered: Cost;
    /** Materials already picked up and on their way. */
    coming: Cost;
    /** Share of the building work done, 0 to 1. */
    progress: number;
    /** Trees or boulders still stand in the way. */
    blocked?: boolean;
    /** Builders see to it before other sites. */
    urgent?: boolean;
    /** The building stands and is in use; this is work on enlarging it. */
    upgrade?: boolean;
}

export interface Fire {
    /** 0 (out) to 1 (raging). */
    strength: number;
    /** At 1 the building is lost. */
    damage: number;
}

export interface Field {
    /** What grows here; wheat if nothing else was chosen. */
    kind?: CropKind;
    /** A second crop sharing the field. */
    second?: CropKind;
    /** 0 (sown) to 1 (ripe). */
    growth: number;
    /** Loads still standing once ripe. */
    loads: number;
}

export interface Store {
    level: number;
    /** What each place holds; an empty place is null. */
    goods: (Resource | null)[];
}

/** Which way a building's entrance looks: to the south, towards the viewer, unless turned. */
export type Facing4 = "s" | "w" | "n" | "e";

export const TURNS: Facing4[] = ["s", "w", "n", "e"];

export interface Building extends TileArea {
    facing?: Facing4;
    id: number;
    type: string;
    /** Present until the building is finished. */
    site?: Site;
    crop?: Field;
    store?: Store;
    /** Stages of a great work already raised. */
    stage?: number;
    /** How far a street item without a path beside it has fallen into disrepair, 0 to 1. */
    decay?: number;
    fire?: Fire;
    /** Present while it is being taken down. */
    razing?: { progress: number };
    /** How far it has been widened, for those that serve the places about them: one is the first. */
    level?: number;
    /** Fed with Flux, and doing twice its work. */
    infused?: boolean;
    /** How far Flux has stained it, 0 to 1. */
    taint?: number;
    /** Stained through: it has stopped working until it settles. */
    woken?: boolean;
    /** Put out of use for a while: overgrown, or hushed by a silence. */
    stilled?: { until: number; by: "moss" | "silence" | "wear" };
    /** A ward stone with no Flux left to burn. */
    dark?: boolean;
    /** A picture held regardless of what it holds, for putting on show. */
    look?: string;
}

/** How many times over a building does its work. */
export function boostOf(building: Building): number {
    return building.woken || building.stilled ? 0 : building.infused ? 2 : 1;
}

export function plantKey(plant: { x: number; y: number }): string {
    return `${plant.x},${plant.y}`;
}

/** Work ordered on a tile: road or foundation to be laid, or whatever lies there to be taken up. */
export interface Planned {
    kind: SurfaceKind | "remove";
    tier: number;
}

/** A tree or boulder that somebody has been asked to take down. */
export interface Order {
    x: number;
    y: number;
    tree: boolean;
}

/** Felled for good, so that nothing grows back where work was ordered. */
const FOREVER = Number.MAX_SAFE_INTEGER;

/** Everything about a settlement that has to be saved. */
export interface SettlementData {
    roads: number[];
    foundations: number[];
    cleared: number[];
    felled: [string, number][];
    buildings: Building[];
    nextId: number;
    /** Grades above the first, by tile. */
    roadTiers?: [number, number][];
    floorTiers?: [number, number][];
    plans?: [number, Planned][];
    marked?: number[];
}

export function placementOf(type: string) {
    return getSpriteDef(type).placement ?? "ground";
}

/** Whether a building is standing and doing its job. */
export function inUse(building: Building): boolean {
    return (!building.site || !!building.site.upgrade) && !building.razing && !building.decay;
}

/** The pixel where a building meets the ground in front of its entrance. */
export function entranceOf(building: Building): { x: number; y: number } {
    const door = getSpriteDef(building.type).door ?? 0;
    const left = building.tx * TILE;
    const top = building.ty * TILE;
    const across = building.width * TILE;
    const deep = building.height * TILE;

    switch (building.facing) {
        case "n":
            return { x: left + across / 2 - door, y: top };
        case "w":
            return { x: left, y: top + deep / 2 };
        case "e":
            return { x: left + across, y: top + deep / 2 };
        default:
            return { x: left + across / 2 + door, y: top + deep };
    }
}

/** The tile in front of a building's entrance. */
export function doorOf(building: Building): Tile {
    const { x, y } = entranceOf(building);

    switch (building.facing) {
        case "n":
            return { tx: Math.floor(x / TILE), ty: building.ty - 1 };
        case "w":
            return { tx: building.tx - 1, ty: Math.floor(y / TILE) };
        case "e":
            return { tx: building.tx + building.width, ty: Math.floor(y / TILE) };
        default:
            return { tx: Math.floor(x / TILE), ty: building.ty + building.height };
    }
}

/** Whether a thing can be walked up to from any side. */
export function isOpen(type: string): boolean {
    return !!getSpriteDef(type).open;
}

/** Whether a thing stands on the grid, and so can be made to face any of four ways. */
export function canTurn(type: string): boolean {
    return getSpriteDef(type).footprint !== undefined;
}

const SIDEWAYS: Facing4[] = ["w", "e"];

/**
 * The ground a building covers. Side on it is as wide as it was deep, unless it
 * has a shape of its own for standing that way.
 */
export function footprintOf(type: string, facing: Facing4 = "s"): [number, number] {
    const { footprint = [1, 1], sideFootprint } = getSpriteDef(type);
    const [width, height] = footprint;

    if (!canTurn(type) || !SIDEWAYS.includes(facing)) {
        return [width, height];
    }

    return sideFootprint ? [...sideFootprint] : [height, width];
}

/** The footprint of a building whose cursor tile is its bottom middle. */
export function footprintAt(type: string, cursor: Tile, facing: Facing4 = "s"): TileArea {
    const [width, height] = footprintOf(type, facing);

    return { tx: cursor.tx - Math.floor((width - 1) / 2), ty: cursor.ty - height + 1, width, height };
}

/** Spots, from its foot, that a tree's picture covers: across, and up, in pixels. */
const CROWN = [-7, 0, 7].flatMap((dx) => [1, 10, 21].map((up): [number, number] => [dx, up]));
/** How near the middle line of a diagonal stretch of road a thing is in its way, in pixels. */
const LINK_REACH = 8;

type Rooted = { x: number; y: number; kind: Parameters<typeof isTree>[0] };

/** The spots a plant takes up on screen: its foot, and for a tree the whole of its crown. */
function spotsOf(plant: Rooted): [number, number][] {
    return isTree(plant.kind)
        ? [[plant.x, plant.y], ...CROWN.map(([dx, up]): [number, number] => [plant.x + dx, plant.y - up])]
        : [[plant.x, plant.y]];
}

function distanceToSegment(x: number, y: number, x1: number, y1: number, x2: number, y2: number) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const along = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));

    return Math.hypot(x - x1 - dx * along, y - y1 - dy * along);
}

/** `plantsOnly` means the ground picture is unchanged and only vegetation differs. */
type Listener = (area: TileArea, plantsOnly: boolean) => void;

export function tileFrom(key: number): Tile {
    return { tx: (key % (1 << 21)) - (1 << 20), ty: Math.floor(key / (1 << 21)) - (1 << 20) };
}

export function tilesOf({ tx, ty, width, height }: TileArea): Tile[] {
    return Array.from({ length: width * height }, (_, index) => ({
        tx: tx + (index % width),
        ty: ty + Math.floor(index / width),
    }));
}

/**
 * Everything the player has changed about the world, on a tile grid: buildings,
 * foundations, roads and cleared ground. It holds no drawing code.
 *
 * Buildings fill their tiles. Street items, such as lanterns, stand on a road or
 * foundation without blocking the way.
 */
export class Settlement {
    readonly buildings = new Map<number, Building>();
    /** Roads and foundations by tile, with their grade. */
    readonly roads = new Map<number, number>();
    readonly foundations = new Map<number, number>();
    readonly plans = new Map<number, Planned>();
    /** Tiles the player wants cleared. */
    readonly marked = new Set<number>();
    /** The trees and boulders that stand in the way of ordered work. */
    readonly orders = new Map<string, Order>();
    /** Tiles whose vegetation has been removed. */
    readonly cleared = new Set<number>();
    /** Single plants that were felled or broken up, and when each grows back. */
    readonly felled = new Map<string, number>();

    /** Spots in the wild that no tree grows over, so that what stands there can be seen. */
    private glades: { x: number; y: number }[] = [];
    /** Which plants are hidden by what has been built, remembered until something changes. */
    private hidden = new Map<string, boolean>();
    private solid = new Map<number, number>();
    private street = new Map<number, number>();
    private listeners = new Set<Listener>();
    private nextId = 1;

    constructor(readonly terrain: TerrainMap) {}

    subscribe(listener: Listener) {
        this.listeners.add(listener);

        return () => {
            this.listeners.delete(listener);
        };
    }

    private notify(area: TileArea, plantsOnly = false) {
        // Felling and regrowth change no buildings, so what those hide stays the same.
        if (!plantsOnly) {
            this.hidden.clear();
        }

        for (const listener of this.listeners) {
            listener(area, plantsOnly);
        }
    }

    private lookUp(index: Map<number, number>, tx: number, ty: number): Building | undefined {
        const id = index.get(tileKey(tx, ty));

        return id === undefined ? undefined : this.buildings.get(id);
    }

    /** The building or street item on a tile. */
    buildingAt(tx: number, ty: number): Building | undefined {
        return this.lookUp(this.street, tx, ty) ?? this.lookUp(this.solid, tx, ty);
    }

    /** The building that blocks a tile, if any. */
    obstacleAt(tx: number, ty: number): Building | undefined {
        const found = this.lookUp(this.solid, tx, ty);

        // A seat is something to step over, not to walk round.
        return found?.type === "log-seat" ? undefined : found;
    }

    hasRoad(tx: number, ty: number): boolean {
        return this.roads.has(tileKey(tx, ty));
    }

    /** Whether a tile lies under a campfire that stands in the middle of paving, which then runs beneath it. */
    isHearthGround(tx: number, ty: number): boolean {
        const found = this.lookUp(this.solid, tx, ty);

        if (found?.type !== "campfire") {
            return false;
        }

        let paved = 0;

        for (let x = found.tx - 1; x <= found.tx + found.width; x++) {
            paved += Number(this.hasRoad(x, found.ty - 1)) + Number(this.hasRoad(x, found.ty + found.height));
        }

        return paved >= found.width;
    }

    hasFoundation(tx: number, ty: number): boolean {
        return this.foundations.has(tileKey(tx, ty));
    }

    isPaved(tx: number, ty: number): boolean {
        return this.hasRoad(tx, ty) || this.hasFoundation(tx, ty);
    }

    /** The buildings whose entrance opens onto a tile. */
    entrancesOnto(tx: number, ty: number): Building[] {
        const found: Building[] = [];

        // A doorstep always lies right beside the building it serves.
        for (const [dx, dy] of [
            [0, -1],
            [0, 1],
            [-1, 0],
            [1, 0],
        ]) {
            const building = this.lookUp(this.solid, tx + dx!, ty + dy!);

            if (building && !found.includes(building) && placementOf(building.type) === "foundation") {
                const door = doorOf(building);

                if (door.tx === tx && door.ty === ty) {
                    found.push(building);
                }
            }
        }

        return found;
    }

    /** Whether a road reaches a building's entrance. Only buildings that need one can lack it. */
    isConnected(building: Building): boolean {
        if (placementOf(building.type) !== "foundation") {
            return true;
        }

        const door = doorOf(building);

        return this.isPaved(door.tx, door.ty);
    }

    /** Structures need level, dry and empty ground. Street items need paving instead. */
    canBuildOn(tx: number, ty: number, type: string): boolean {
        if (!this.terrain.at(tx, ty).level || this.buildingAt(tx, ty)) {
            return false;
        }

        if (placementOf(type) === "street") {
            return this.hasPathBy(tx, ty);
        }

        // A seat is stepped over, so it may stand on a path.
        if (type === "log-seat") {
            return true;
        }

        return !this.hasRoad(tx, ty) && this.plans.get(tileKey(tx, ty))?.kind !== "road";
    }

    canBuild(area: TileArea, type: string): boolean {
        return tilesOf(area).every(({ tx, ty }) => this.canBuildOn(tx, ty, type));
    }

    /**
     * Places a structure. Without a site it stands at once and the ground is cleared
     * for it. A site waits until whatever grows there has been taken down.
     */
    build(type: string, area: TileArea, site?: Site, facing: Facing4 = "s"): Building | null {
        if (!this.canBuild(area, type)) {
            return null;
        }

        const { tx, ty, width, height } = area;
        const building: Building = { tx, ty, width, height, id: this.nextId++, type, site };

        if (facing !== "s" && canTurn(type)) {
            building.facing = facing;
        }

        if (type === "crop-plot") {
            building.crop = { growth: 0, loads: 0 };
        }

        if (site) {
            site.blocked = this.obstructions(area).length > 0;
        }

        this.occupy(building);

        if (!site?.blocked) {
            this.prepare(building);
        }

        this.refreshOrders();
        this.notify(area);

        return building;
    }

    /** Readies the ground under a building: cleared, and floored if it needs a foundation. */
    private prepare(building: Building) {
        this.hidden.clear();

        for (const { tx, ty } of tilesOf(building)) {
            const key = tileKey(tx, ty);

            this.cleared.add(key);

            if (placementOf(building.type) === "foundation" && !this.foundations.has(key)) {
                this.foundations.set(key, 1);
            }
        }
    }

    private occupy(building: Building) {
        const index = placementOf(building.type) === "street" ? this.street : this.solid;

        this.buildings.set(building.id, building);
        this.hidden.clear();

        for (const { tx, ty } of tilesOf(building)) {
            index.set(tileKey(tx, ty), building.id);
        }
    }

    /** Tells onlookers that a building changed, for instance by being finished. */
    touch(building: Building) {
        this.notify(building);
    }

    /** Buildings of the given type that are finished and in use. */
    finished(type: string): Building[] {
        return [...this.buildings.values()].filter((building) => building.type === type && inUse(building));
    }

    /** Whether a path or floor lies on a tile or right beside it, which street items need. */
    hasPathBy(tx: number, ty: number): boolean {
        return [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => this.isPaved(tx + dx, ty + dy)));
    }

    /** Felled plants that will grow back, which leave the land stripped until then. */
    *stripped(): Iterable<string> {
        for (const [key, until] of this.felled) {
            if (until < FOREVER) {
                yield key;
            }
        }
    }

    /** Takes away a single plant until a given time, or for good if it stood in the way. */
    fell(plant: { x: number; y: number }, until: number) {
        const key = plantKey(plant);
        const ordered = this.orders.has(key);

        this.felled.set(key, ordered ? FOREVER : until);
        this.notify({ ...tileOf(plant.x, plant.y), width: 1, height: 1 }, true);

        if (ordered) {
            this.refreshOrders();
        }
    }

    /** Lets felled plants grow back. */
    regrow(now: number) {
        for (const [key, until] of this.felled) {
            if (until <= now) {
                const [x, y] = key.split(",").map(Number) as [number, number];

                this.felled.delete(key);
                this.notify({ ...tileOf(x, y), width: 1, height: 1 }, true);
            }
        }
    }

    /** Roads can climb hills and passes, but not cross water or cliffs. */
    canPave(tx: number, ty: number): boolean {
        const terrain = this.terrain.at(tx, ty);

        return !terrain.water && !terrain.steep && !this.obstacleAt(tx, ty);
    }

    /** Foundations also go under standing buildings, to improve them. */
    canLay(tx: number, ty: number): boolean {
        const below = this.obstacleAt(tx, ty);

        return (
            this.terrain.at(tx, ty).level &&
            !this.hasRoad(tx, ty) &&
            (!below || placementOf(below.type) === "foundation")
        );
    }

    roadTier(tx: number, ty: number): number {
        return this.roads.get(tileKey(tx, ty)) ?? 0;
    }

    floorTier(tx: number, ty: number): number {
        return this.foundations.get(tileKey(tx, ty)) ?? 0;
    }

    /** The grade of foundation under the whole of a building: that of its poorest tile. */
    floorUnder(building: Building): number {
        if (placementOf(building.type) !== "foundation") {
            return 0;
        }

        return Math.min(...tilesOf(building).map(({ tx, ty }) => this.floorTier(tx, ty)));
    }

    bedsIn(building: Building): number {
        const { beds } = rulesFor(building.type);

        return beds && !building.site && !building.razing
            ? (beds + FLOOR_BEDS[this.floorUnder(building)]!) * boostOf(building)
            : 0;
    }

    /**
     * The worth of the finished buildings of a type, counting an infused one twice.
     * Where only so many ever count, it is the best of them that do.
     */
    strength(type: string, most = Infinity): number {
        return this.finished(type)
            .map(boostOf)
            .sort((a, b) => b - a)
            .slice(0, most)
            .reduce((sum, boost) => sum + boost, 0);
    }

    /** Whether laying this grade on a tile would change anything. */
    wants(kind: SurfaceKind, tier: number, tx: number, ty: number): boolean {
        if (kind === "road") {
            return this.canPave(tx, ty) && this.roadTier(tx, ty) < tier;
        }

        return this.canLay(tx, ty) && this.floorTier(tx, ty) < tier;
    }

    private put(kind: SurfaceKind, tier: number, tx: number, ty: number) {
        const key = tileKey(tx, ty);

        if (kind === "road") {
            this.foundations.delete(key);
            this.roads.set(key, tier);
        } else {
            this.foundations.set(key, tier);
        }

        this.cleared.add(key);
        this.plans.delete(key);
        this.notify({ tx, ty, width: 1, height: 1 });
    }

    private apply(kind: SurfaceKind, tiles: Tile[], tier: number): number {
        const fresh = tiles.filter(({ tx, ty }) => this.wants(kind, tier, tx, ty));

        for (const { tx, ty } of fresh) {
            this.put(kind, tier, tx, ty);
        }

        this.refreshOrders();

        return fresh.length;
    }

    /** Lays road at once, clearing whatever grows there. Returns how many tiles changed. */
    pave(tiles: Tile[], tier = 1): number {
        return this.apply("road", tiles, tier);
    }

    /** Lays foundation at once. */
    lay(tiles: Tile[], tier = 1): number {
        return this.apply("floor", tiles, tier);
    }

    /** Orders road or foundation, for builders to lay once the way is clear. */
    plan(kind: SurfaceKind, tiles: Tile[], tier: number): number {
        let ordered = 0;

        for (const { tx, ty } of tiles) {
            const key = tileKey(tx, ty);
            const planned = this.plans.get(key);

            if (this.wants(kind, tier, tx, ty) && (planned?.kind !== kind || planned.tier !== tier)) {
                this.plans.set(key, { kind, tier });
                ordered++;
            }
        }

        this.refreshOrders();

        return ordered;
    }

    /** Orders the road or foundation on a tile to be taken up. */
    planRemoval(tx: number, ty: number): boolean {
        const key = tileKey(tx, ty);

        if (!this.isPaved(tx, ty) || this.plans.get(key)?.kind === "remove") {
            return false;
        }

        this.plans.set(key, { kind: "remove", tier: 0 });

        return true;
    }

    /** Lays a planned tile, or takes it up. */
    complete(key: number): boolean {
        const planned = this.plans.get(key);

        if (!planned) {
            return false;
        }

        const { tx, ty } = tileFrom(key);

        if (planned.kind === "remove") {
            this.plans.delete(key);

            if (!this.roads.delete(key) && !this.foundations.delete(key)) {
                return false;
            }

            this.notify({ tx, ty, width: 1, height: 1 });
            this.refreshOrders();

            return true;
        }

        if (!this.wants(planned.kind, planned.tier, tx, ty)) {
            this.plans.delete(key);

            return false;
        }

        this.put(planned.kind, planned.tier, tx, ty);
        this.refreshOrders();

        return true;
    }

    /** Calls off the clearing of some tiles. */
    unmark(tiles: Tile[]): number {
        const lifted = tiles.filter(({ tx, ty }) => this.marked.delete(tileKey(tx, ty))).length;

        if (lifted) {
            this.refreshOrders();
        }

        return lifted;
    }

    /** Asks for the trees and boulders on some tiles to be taken down. */
    mark(tiles: Tile[]): number {
        const fresh = tiles.filter(
            ({ tx, ty }) =>
                !this.marked.has(tileKey(tx, ty)) && this.standingOn({ tx, ty }).some((plant) => plant),
        );

        for (const { tx, ty } of fresh) {
            this.marked.add(tileKey(tx, ty));
        }

        this.refreshOrders();

        return fresh.length;
    }

    /** The trees and boulders rooted on a tile and still standing. */
    private standingOn({ tx, ty }: Tile) {
        return this.terrain
            .at(tx, ty)
            .plants.filter(
                (plant) => (isTree(plant.kind) || plant.kind === "rock") && !this.isRemoved(plant),
            );
    }

    /** Whether road lies, or is going to lie, on a tile. */
    private willPave(tx: number, ty: number): boolean {
        return this.hasRoad(tx, ty) || this.plans.get(tileKey(tx, ty))?.kind === "road";
    }

    /** The diagonal stretches of road that would leave a tile, as pixel segments. */
    private diagonalsFrom({ tx, ty }: Tile): [number, number, number, number][] {
        const x = (tx + 0.5) * TILE;
        const y = (ty + 0.5) * TILE;

        return [-1, 1].flatMap((sx) =>
            [-1, 1].flatMap((sy): [number, number, number, number][] =>
                this.willPave(tx + sx, ty + sy) && !this.willPave(tx + sx, ty) && !this.willPave(tx, ty + sy)
                    ? [[x, y, x + sx * TILE, y + sy * TILE]]
                    : [],
            ),
        );
    }

    /** What stands in the way of building on an area, counting crowns that would hang over it. */
    obstructions(area: TileArea, road = false) {
        const links = road ? this.diagonalsFrom(area) : [];
        const inside = (x: number, y: number) =>
            (x >= area.tx * TILE &&
                x < (area.tx + area.width) * TILE &&
                y >= area.ty * TILE &&
                y < (area.ty + area.height) * TILE) ||
            links.some((link) => distanceToSegment(x, y, ...link) < LINK_REACH);
        const around = tilesOf({
            tx: area.tx - 1,
            ty: area.ty - 1,
            width: area.width + 2,
            height: area.height + 3,
        });

        return around.flatMap((tile) =>
            this.standingOn(tile).filter((plant) => spotsOf(plant).some(([x, y]) => inside(x, y))),
        );
    }

    /** Whether a planned tile can be laid now. */
    isReady(key: number): boolean {
        const planned = this.plans.get(key);

        return (
            planned?.kind === "remove" ||
            !this.obstructions({ ...tileFrom(key), width: 1, height: 1 }, planned?.kind === "road").length
        );
    }

    /** Gathers up everything that stands in the way, and moves on whatever no longer waits. */
    refreshOrders() {
        this.orders.clear();

        const want = (plants: { x: number; y: number; kind: Parameters<typeof isTree>[0] }[]) => {
            for (const plant of plants) {
                this.orders.set(plantKey(plant), { x: plant.x, y: plant.y, tree: isTree(plant.kind) });
            }
        };

        for (const building of this.buildings.values()) {
            if (!building.site?.blocked) {
                continue;
            }

            const remaining = this.obstructions(building);

            if (remaining.length) {
                want(remaining);
            } else {
                building.site.blocked = false;
                this.prepare(building);
                this.notify(building);
            }
        }

        for (const [key, { kind }] of this.plans) {
            if (kind !== "remove") {
                want(this.obstructions({ ...tileFrom(key), width: 1, height: 1 }, kind === "road"));
            }
        }

        for (const key of this.marked) {
            const tile = tileFrom(key);
            const remaining = this.standingOn(tile);

            if (remaining.length) {
                want(remaining);
            } else {
                this.marked.delete(key);
                this.cleared.add(key);
                this.notify({ ...tile, width: 1, height: 1 });
            }
        }
    }

    private removeBuilding(building: Building) {
        this.buildings.delete(building.id);

        for (const { tx, ty } of tilesOf(building)) {
            const key = tileKey(tx, ty);
            const index = placementOf(building.type) === "street" ? this.street : this.solid;

            index.delete(key);
        }

        this.notify(building);
    }

    /**
     * Removes the topmost thing on a tile: a street item or building first, then
     * orders, then the road or foundation beneath. Cleared ground stays cleared.
     */
    demolish(tx: number, ty: number): boolean {
        const building = this.buildingAt(tx, ty);
        const key = tileKey(tx, ty);

        if (building) {
            this.removeBuilding(building);
        } else if (!this.plans.delete(key) && !this.marked.delete(key)) {
            if (!this.roads.delete(key) && !this.foundations.delete(key)) {
                return false;
            }

            this.notify({ tx, ty, width: 1, height: 1 });
        }

        this.refreshOrders();

        return true;
    }

    /** Loses one stretch of road, as to a storm. */
    washOut(key: number): boolean {
        if (!this.roads.delete(key)) {
            return false;
        }

        this.notify({ ...tileFrom(key), width: 1, height: 1 });

        return true;
    }

    private isBuiltOver(tx: number, ty: number): boolean {
        const key = tileKey(tx, ty);

        if (this.roads.has(key) || this.foundations.has(key)) {
            return true;
        }

        const building = this.lookUp(this.solid, tx, ty);

        return building !== undefined && !building.site?.blocked;
    }

    /** Whether something built shows at a pixel of the world, diagonal stretches of road included. */
    private isBuiltAt(x: number, y: number): boolean {
        const tx = Math.floor(x / TILE);
        const ty = Math.floor(y / TILE);

        if (this.isBuiltOver(tx, ty)) {
            return true;
        }

        // A diagonal road between two neighbours cuts across this tile's corner.
        return [-1, 1].some((sx) =>
            [-1, 1].some(
                (sy) =>
                    this.hasRoad(tx + sx, ty) &&
                    this.hasRoad(tx, ty + sy) &&
                    !this.hasRoad(tx + sx, ty + sy) &&
                    distanceToSegment(
                        x,
                        y,
                        (tx + sx + 0.5) * TILE,
                        (ty + 0.5) * TILE,
                        (tx + 0.5) * TILE,
                        (ty + sy + 0.5) * TILE,
                    ) < LINK_REACH,
            ),
        );
    }

    /** Keeps trees off some places, given by the tile each stands on. */
    openGlades(places: Tile[]) {
        this.glades = places.map(({ tx, ty }) => ({ x: (tx + 0.5) * TILE, y: (ty + 1) * TILE }));
        this.hidden.clear();
    }

    private inGlade({ x, y }: Rooted): boolean {
        // A tree a little way south reaches up over the place, so more is cleared that way.
        return this.glades.some(
            (glade) => Math.abs(x - glade.x) < 36 && y > glade.y - 30 && y < glade.y + 42,
        );
    }

    /** Whether a plant standing at a world position has been removed. */
    isRemoved(plant: Rooted): boolean {
        const { tx, ty } = tileOf(plant.x, plant.y);
        const key = plantKey(plant);

        if (this.cleared.has(tileKey(tx, ty)) || this.felled.has(key) || this.inGlade(plant)) {
            return true;
        }

        let hidden = this.hidden.get(key);

        if (hidden === undefined) {
            // A tree beside a road or building would hang its crown over it.
            hidden = spotsOf(plant).some(([x, y]) => this.isBuiltAt(x, y));
            this.hidden.set(key, hidden);
        }

        return hidden;
    }

    /** Whether a felled tree should leave a stump: only on open cleared ground. */
    leavesStump(plant: { x: number; y: number }): boolean {
        const { tx, ty } = tileOf(plant.x, plant.y);

        return (
            (this.cleared.has(tileKey(tx, ty)) || this.felled.has(plantKey(plant))) &&
            !this.isBuiltOver(tx, ty)
        );
    }

    toData(): SettlementData {
        return {
            roads: [...this.roads.keys()],
            foundations: [...this.foundations.keys()],
            roadTiers: [...this.roads].filter(([, tier]) => tier > 1),
            floorTiers: [...this.foundations].filter(([, tier]) => tier > 1),
            plans: [...this.plans],
            marked: [...this.marked],
            cleared: [...this.cleared],
            felled: [...this.felled],
            buildings: [...this.buildings.values()],
            nextId: this.nextId,
        };
    }

    /**
     * Gives buildings saved with an older shape the one they have now, growing away
     * from their door. Where there is no room for that they keep the old one.
     */
    private refit() {
        for (const building of [...this.buildings.values()]) {
            const [width, height] = footprintOf(building.type, building.facing);

            if (building.width === width && building.height === height) {
                continue;
            }

            const tx = building.facing === "e" ? building.tx + building.width - width : building.tx;
            const bottom = building.ty + building.height;
            const before = doorOf(building);
            const joined = this.isPaved(before.tx, before.ty);

            this.removeBuilding(building);

            const area = [0, 1, -1]
                .map((shift) => ({ tx, ty: bottom - height + shift, width, height }))
                .find((candidate) => this.canBuild(candidate, building.type));

            Object.assign(building, area);
            this.occupy(building);

            if (!area) {
                continue;
            }

            if (!building.site?.blocked) {
                this.prepare(building);
            }

            const door = doorOf(building);

            // The doorstep may have moved a tile along the wall: its path is carried across.
            if (joined && !this.isPaved(door.tx, door.ty)) {
                this.roads.set(tileKey(door.tx, door.ty), 1);
            }
        }
    }

    restore(data: SettlementData) {
        data.roads.forEach((key) => this.roads.set(key, 1));
        data.foundations.forEach((key) => this.foundations.set(key, 1));
        data.roadTiers?.forEach(([key, tier]) => this.roads.set(key, tier));
        data.floorTiers?.forEach(([key, tier]) => this.foundations.set(key, tier));

        for (const building of data.buildings) {
            this.occupy(structuredClone(building));
        }

        this.refit();
        data.cleared.forEach((key) => this.cleared.add(key));
        data.felled.forEach(([key, until]) => this.felled.set(key, until));
        data.plans?.forEach(([key, planned]) => this.plans.set(key, { ...planned }));
        data.marked?.forEach((key) => this.marked.add(key));
        this.nextId = data.nextId;
        this.hidden.clear();
        this.refreshOrders();
    }
}
