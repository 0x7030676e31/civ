import type { Cost } from "../game/resources";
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

/** Everything about a settlement that has to be saved. */
export interface SettlementData {
    roads: number[];
    foundations: number[];
    cleared: number[];
    felled: [string, number][];
    buildings: Building[];
    nextId: number;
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

function tilesOf({ tx, ty, width, height }: TileArea): Tile[] {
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
    readonly roads = new Set<number>();
    readonly foundations = new Set<number>();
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

        return placementOf(type) === "street" ? this.isPaved(tx, ty) : !this.hasRoad(tx, ty);
    }

    canBuild(area: TileArea, type: string): boolean {
        return tilesOf(area).every(({ tx, ty }) => this.canBuildOn(tx, ty, type));
    }

    /** Places a structure, felling trees and laying its foundation as part of the work. */
    build(type: string, area: TileArea, site?: Site): Building | null {
        if (!this.canBuild(area, type)) {
            return null;
        }

        const { tx, ty, width, height } = area;
        const building: Building = { tx, ty, width, height, id: this.nextId++, type, site };

        if (type === "crop-plot") {
            building.crop = { growth: 0, loads: 0 };
        }

        this.occupy(building);

        if (placementOf(type) === "foundation") {
            for (const tile of tilesOf(area)) {
                this.foundations.add(tileKey(tile.tx, tile.ty));
            }
        }

        this.notify(area);

        return building;
    }

    private occupy(building: Building) {
        const index = placementOf(building.type) === "street" ? this.street : this.solid;

        this.buildings.set(building.id, building);

        for (const { tx, ty } of tilesOf(building)) {
            index.set(tileKey(tx, ty), building.id);
            this.cleared.add(tileKey(tx, ty));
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

    /** Takes away a single plant until a given time. */
    fell(plant: { x: number; y: number }, until: number) {
        this.felled.set(plantKey(plant), until);
        this.notify({ ...tileOf(plant.x, plant.y), width: 1, height: 1 }, true);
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

    canLay(tx: number, ty: number): boolean {
        return this.terrain.at(tx, ty).level && !this.obstacleAt(tx, ty) && !this.hasRoad(tx, ty);
    }

    private add(tiles: Tile[], into: Set<number>, allowed: (tx: number, ty: number) => boolean): number {
        const fresh = tiles.filter(({ tx, ty }) => allowed(tx, ty) && !this.isPaved(tx, ty));

        for (const { tx, ty } of fresh) {
            into.add(tileKey(tx, ty));
            this.cleared.add(tileKey(tx, ty));
            this.notify({ tx, ty, width: 1, height: 1 });
        }

        return fresh.length;
    }

    /** Lays road, clearing whatever grows there. Returns how many tiles are new. */
    pave(tiles: Tile[]): number {
        return this.add(tiles, this.roads, (tx, ty) => this.canPave(tx, ty));
    }

    /** Lays bare foundation, ready to build on. */
    lay(tiles: Tile[]): number {
        return this.add(tiles, this.foundations, (tx, ty) => this.canLay(tx, ty));
    }

    /** Fells trees and removes undergrowth without building anything. */
    clear(tiles: Tile[]): number {
        const fresh = tiles.filter(
            ({ tx, ty }) => !this.cleared.has(tileKey(tx, ty)) && this.terrain.at(tx, ty).plants.length > 0,
        );

        for (const { tx, ty } of fresh) {
            this.cleared.add(tileKey(tx, ty));
            this.notify({ tx, ty, width: 1, height: 1 });
        }

        return fresh.length;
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
     * the road or foundation beneath. The ground stays cleared.
     */
    demolish(tx: number, ty: number): boolean {
        const building = this.buildingAt(tx, ty);

        if (building) {
            this.removeBuilding(building);

            return true;
        }

        const key = tileKey(tx, ty);

        if (this.roads.delete(key) || this.foundations.delete(key)) {
            this.notify({ tx, ty, width: 1, height: 1 });

            return true;
        }

        return false;
    }

    /** Loses one stretch of road, as to a storm. */
    washOut(key: number): boolean {
        if (!this.roads.delete(key)) {
            return false;
        }

        const ty = Math.floor(key / (1 << 21)) - (1 << 20);
        const tx = (key % (1 << 21)) - (1 << 20);

        this.notify({ tx, ty, width: 1, height: 1 });

        return true;
    }

    private isBuiltOver(tx: number, ty: number): boolean {
        const key = tileKey(tx, ty);

        return this.roads.has(key) || this.foundations.has(key) || this.solid.has(key);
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
            roads: [...this.roads],
            foundations: [...this.foundations],
            cleared: [...this.cleared],
            felled: [...this.felled],
            buildings: [...this.buildings.values()],
            nextId: this.nextId,
        };
    }

    restore(data: SettlementData) {
        data.roads.forEach((key) => this.roads.add(key));
        data.foundations.forEach((key) => this.foundations.add(key));

        for (const building of data.buildings) {
            this.occupy(structuredClone(building));
        }

        // Cleared tiles are restored last: occupying a building adds to them.
        data.cleared.forEach((key) => this.cleared.add(key));
        data.felled.forEach(([key, until]) => this.felled.set(key, until));
        this.nextId = data.nextId;
    }
}
