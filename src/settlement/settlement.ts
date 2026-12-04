import { getSpriteDef } from "../render/sprites";
import { isTree } from "../world/vegetation";
import { TILE } from "../world/worldgen";
import type { TerrainMap } from "./terrainMap";
import { tileKey, tileOf, type Tile, type TileArea } from "./tiles";

export interface Building extends TileArea {
    id: number;
    type: string;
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

type Listener = (area: TileArea) => void;

/**
 * Everything the player has changed about the world, on a tile grid: buildings,
 * roads and cleared ground. It holds no drawing code.
 */
export class Settlement {
    readonly buildings = new Map<number, Building>();
    readonly roads = new Set<number>();
    /** Tiles whose vegetation has been removed. */
    readonly cleared = new Set<number>();

    private occupied = new Map<number, number>();
    private listeners = new Set<Listener>();
    private nextId = 1;

    constructor(readonly terrain: TerrainMap) {}

    subscribe(listener: Listener) {
        this.listeners.add(listener);

        return () => {
            this.listeners.delete(listener);
        };
    }

    private notify(area: TileArea) {
        for (const listener of this.listeners) {
            listener(area);
        }
    }

    buildingAt(tx: number, ty: number): Building | undefined {
        const id = this.occupied.get(tileKey(tx, ty));

        return id === undefined ? undefined : this.buildings.get(id);
    }

    hasRoad(tx: number, ty: number): boolean {
        return this.roads.has(tileKey(tx, ty));
    }

    /** Buildings need level, dry and empty ground. Trees are felled as part of building. */
    canBuildOn(tx: number, ty: number): boolean {
        return this.terrain.at(tx, ty).level && !this.buildingAt(tx, ty) && !this.hasRoad(tx, ty);
    }

    canBuild(area: TileArea): boolean {
        for (let ty = area.ty; ty < area.ty + area.height; ty++) {
            for (let tx = area.tx; tx < area.tx + area.width; tx++) {
                if (!this.canBuildOn(tx, ty)) {
                    return false;
                }
            }
        }

        return true;
    }

    build(type: string, area: TileArea): Building | null {
        if (!this.canBuild(area)) {
            return null;
        }

        const building: Building = { ...area, id: this.nextId++, type };

        this.buildings.set(building.id, building);

        for (let ty = area.ty; ty < area.ty + area.height; ty++) {
            for (let tx = area.tx; tx < area.tx + area.width; tx++) {
                this.occupied.set(tileKey(tx, ty), building.id);
                this.cleared.add(tileKey(tx, ty));
            }
        }

        this.notify(area);

        return building;
    }

    /** Roads can climb hills and passes, but not cross water or cliffs. */
    canPave(tx: number, ty: number): boolean {
        const terrain = this.terrain.at(tx, ty);

        return !terrain.water && !terrain.steep && !this.buildingAt(tx, ty);
    }

    /** Lays road, clearing whatever grows there. Returns how many tiles are new. */
    pave(tiles: Tile[]): number {
        const laid = tiles.filter(({ tx, ty }) => this.canPave(tx, ty) && !this.hasRoad(tx, ty));

        for (const { tx, ty } of laid) {
            this.roads.add(tileKey(tx, ty));
            this.cleared.add(tileKey(tx, ty));
            this.notify({ tx, ty, width: 1, height: 1 });
        }

        return laid.length;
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

    /** Removes the building or road on a tile. The ground stays cleared. */
    demolish(tx: number, ty: number): boolean {
        const building = this.buildingAt(tx, ty);

        if (building) {
            this.buildings.delete(building.id);

            for (let y = building.ty; y < building.ty + building.height; y++) {
                for (let x = building.tx; x < building.tx + building.width; x++) {
                    this.occupied.delete(tileKey(x, y));
                }
            }

            this.notify(building);

            return true;
        }

        if (this.roads.delete(tileKey(tx, ty))) {
            this.notify({ tx, ty, width: 1, height: 1 });

            return true;
        }

        return false;
    }

    private isBuiltOver(tx: number, ty: number): boolean {
        const key = tileKey(tx, ty);

        return this.roads.has(key) || this.occupied.has(key);
    }

    /** Whether a plant standing at a world position has been removed. */
    isRemoved(plant: { x: number; y: number; kind: Parameters<typeof isTree>[0] }): boolean {
        const { tx, ty } = tileOf(plant.x, plant.y);

        if (this.cleared.has(tileKey(tx, ty))) {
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

        return this.cleared.has(tileKey(tx, ty)) && !this.isBuiltOver(tx, ty);
    }
}
