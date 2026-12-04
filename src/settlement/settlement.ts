import { FLOOR_BEDS, rulesFor, type Cost, type SurfaceKind } from "../game/resources";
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
}

export interface Fire {
    /** 0 (out) to 1 (raging). */
    strength: number;
    /** At 1 the building is lost. */
    damage: number;
}

export interface Crop {
    /** 0 (sown) to 1 (ripe). */
    growth: number;
    /** Loads of grain still standing once ripe. */
    loads: number;
}

export interface Building extends TileArea {
    id: number;
    type: string;
    /** Present until the building is finished. */
    site?: Site;
    crop?: Crop;
    fire?: Fire;
}

export function plantKey(plant: { x: number; y: number }): string {
    return `${plant.x},${plant.y}`;
}

/** A tile of road or foundation that has been ordered but not yet laid. */
export interface Planned {
    kind: SurfaceKind;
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

/** The pixel where a building meets the ground in front of its entrance. */
export function entranceOf(building: Building): { x: number; y: number } {
    const door = getSpriteDef(building.type).door ?? 0;

    return {
        x: (building.tx + building.width / 2) * TILE + door,
        y: (building.ty + building.height) * TILE,
    };
}

/** The tile in front of a building's entrance. */
export function doorOf(building: Building): Tile {
    return { tx: Math.floor(entranceOf(building).x / TILE), ty: building.ty + building.height };
}

export function footprintOf(type: string): [number, number] {
    return getSpriteDef(type).footprint ?? [1, 1];
}

/** The footprint of a building whose cursor tile is its bottom middle. */
export function footprintAt(type: string, cursor: Tile): TileArea {
    const [width, height] = footprintOf(type);

    return { tx: cursor.tx - Math.floor((width - 1) / 2), ty: cursor.ty - height + 1, width, height };
}

/** How far north of its foot, in pixels, a tree would cover whatever lies there. */
const CROWN_REACH = [TILE * 0.6, TILE * 1.35];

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
        return this.lookUp(this.solid, tx, ty);
    }

    hasRoad(tx: number, ty: number): boolean {
        return this.roads.has(tileKey(tx, ty));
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

        // Footprints are at most a few tiles wide, so only tiles just above need checking.
        for (let dx = -2; dx <= 2; dx++) {
            const building = this.lookUp(this.solid, tx + dx, ty - 1);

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
            return this.isPaved(tx, ty);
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
    build(type: string, area: TileArea, site?: Site): Building | null {
        if (!this.canBuild(area, type)) {
            return null;
        }

        const { tx, ty, width, height } = area;
        const building: Building = { tx, ty, width, height, id: this.nextId++, type, site };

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

        for (const { tx, ty } of tilesOf(building)) {
            index.set(tileKey(tx, ty), building.id);
        }
    }

    /** Tells onlookers that a building changed, for instance by being finished. */
    touch(building: Building) {
        this.notify(building);
    }

    /** Buildings that are finished and of the given type. */
    finished(type: string): Building[] {
        return [...this.buildings.values()].filter((building) => building.type === type && !building.site);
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

        return beds && !building.site ? beds + FLOOR_BEDS[this.floorUnder(building)]! : 0;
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

    /** Lays a planned tile. */
    complete(key: number): boolean {
        const planned = this.plans.get(key);

        if (!planned) {
            return false;
        }

        const { tx, ty } = tileFrom(key);

        if (!this.wants(planned.kind, planned.tier, tx, ty)) {
            this.plans.delete(key);

            return false;
        }

        this.put(planned.kind, planned.tier, tx, ty);
        this.refreshOrders();

        return true;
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

    /** What stands in the way of building on an area, counting crowns that would hang over it. */
    obstructions(area: TileArea) {
        return tilesOf(area).flatMap((tile) => {
            const found = this.standingOn(tile);

            for (const below of [1, 2]) {
                for (const plant of this.standingOn({ tx: tile.tx, ty: tile.ty + below })) {
                    const covers = CROWN_REACH.some(
                        (reach) => Math.floor((plant.y - reach) / TILE) === tile.ty,
                    );

                    if (isTree(plant.kind) && covers) {
                        found.push(plant);
                    }
                }
            }

            return found;
        });
    }

    /** Whether a planned tile can be laid now. */
    isReady(key: number): boolean {
        return !this.obstructions({ ...tileFrom(key), width: 1, height: 1 }).length;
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

        for (const key of this.plans.keys()) {
            want(this.obstructions({ ...tileFrom(key), width: 1, height: 1 }));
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

    /** Whether a plant standing at a world position has been removed. */
    isRemoved(plant: { x: number; y: number; kind: Parameters<typeof isTree>[0] }): boolean {
        const { tx, ty } = tileOf(plant.x, plant.y);

        if (this.cleared.has(tileKey(tx, ty)) || this.felled.has(plantKey(plant))) {
            return true;
        }

        // A tree just south of a road or building would hang its crown over it.
        return (
            isTree(plant.kind) &&
            CROWN_REACH.some((reach) => this.isBuiltOver(tx, Math.floor((plant.y - reach) / TILE)))
        );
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

    restore(data: SettlementData) {
        data.roads.forEach((key) => this.roads.set(key, 1));
        data.foundations.forEach((key) => this.foundations.set(key, 1));
        data.roadTiers?.forEach(([key, tier]) => this.roads.set(key, tier));
        data.floorTiers?.forEach(([key, tier]) => this.foundations.set(key, tier));

        for (const building of data.buildings) {
            this.occupy(structuredClone(building));
        }

        data.cleared.forEach((key) => this.cleared.add(key));
        data.felled.forEach(([key, until]) => this.felled.set(key, until));
        data.plans?.forEach(([key, planned]) => this.plans.set(key, { ...planned }));
        data.marked?.forEach((key) => this.marked.add(key));
        this.nextId = data.nextId;
        this.refreshOrders();
    }
}
