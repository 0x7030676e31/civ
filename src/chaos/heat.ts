import { FLOOR_CALM } from "../game/resources";
import { inUse } from "../settlement/settlement";
import type { World } from "../settlement/world";
import { TILE } from "../world/worldgen";

/** Side of a district, in tiles. */
export const DISTRICT = 8;

export interface District {
    /** District coordinates. */
    column: number;
    row: number;
    /** -1 (soothed) to 1 (seething). */
    heat: number;
}

const BUILT = 0.045;
const PAVED = 0.012;
const STRIPPED = 0.05;

/** How far calm spreads from each soothing building, in districts, and how strongly. */
const SOOTHING: Record<string, { strength: number; reach: number }> = {
    campfire: { strength: 0.2, reach: 1 },
    totem: { strength: 0.3, reach: 1 },
    cairn: { strength: 0.5, reach: 2 },
    "great-hall": { strength: 0.7, reach: 2 },
    lantern: { strength: 0.12, reach: 0 },
    well: { strength: 0.12, reach: 0 },
    shrine: { strength: 0.55, reach: 1 },
    temple: { strength: 0.7, reach: 2 },
};

const key = (column: number, row: number) => `${column},${row}`;

export const districtOf = (tx: number, ty: number) => ({
    column: Math.floor(tx / DISTRICT),
    row: Math.floor(ty / DISTRICT),
});

/**
 * Where chaos gathers: dense building and stripped land heat a district up,
 * shrines and lights cool it, and past troubles leave it warm for a while.
 */
export class HeatMap {
    private cells = new Map<string, District>();

    rebuild(world: World, residue: Map<string, number>) {
        const cells = new Map<string, District>();

        const add = (column: number, row: number, amount: number) => {
            const id = key(column, row);
            const cell = cells.get(id) ?? { column, row, heat: 0 };

            cell.heat += amount;
            cells.set(id, cell);
        };

        const addTile = (tx: number, ty: number, amount: number) => {
            const { column, row } = districtOf(tx, ty);

            add(column, row, amount);
        };

        const addPacked = (packed: number, amount: number) => {
            addTile((packed % (1 << 21)) - (1 << 20), Math.floor(packed / (1 << 21)) - (1 << 20), amount);
        };

        for (const building of world.settlement.buildings.values()) {
            addTile(
                building.tx,
                building.ty,
                building.width *
                    building.height *
                    BUILT *
                    (1 - FLOOR_CALM[world.settlement.floorUnder(building)]!) +
                    (building.fire ? 0.5 : 0),
            );
        }

        for (const [tile, tier] of world.settlement.roads) {
            addPacked(tile, tier === 3 ? PAVED / 2 : PAVED);
        }

        for (const tile of world.settlement.foundations.keys()) {
            addPacked(tile, PAVED);
        }

        for (const plant of world.settlement.stripped()) {
            const [x, y] = plant.split(",").map(Number) as [number, number];

            addTile(Math.floor(x / TILE), Math.floor(y / TILE), STRIPPED);
        }

        for (const outbreak of world.chaos.outbreaks.active) {
            addTile(outbreak.tx, outbreak.ty, 0.3 + outbreak.strength * 0.6);
        }

        for (const [id, amount] of residue) {
            const [column, row] = id.split(",").map(Number) as [number, number];

            add(column, row, amount);
        }

        for (const building of world.settlement.buildings.values()) {
            const calm = inUse(building) ? SOOTHING[building.type] : undefined;

            if (!calm) {
                continue;
            }

            const { column, row } = districtOf(building.tx, building.ty);

            for (let dy = -calm.reach; dy <= calm.reach; dy++) {
                for (let dx = -calm.reach; dx <= calm.reach; dx++) {
                    add(column + dx, row + dy, -calm.strength / (1 + Math.abs(dx) + Math.abs(dy)));
                }
            }
        }

        for (const cell of cells.values()) {
            cell.heat = Math.max(-1, Math.min(1, cell.heat));
        }

        this.cells = cells;
    }

    at(tx: number, ty: number): number {
        const { column, row } = districtOf(tx, ty);

        return this.cells.get(key(column, row))?.heat ?? 0;
    }

    get districts(): Iterable<District> {
        return this.cells.values();
    }

    /** The district seething most, if any is warm at all. */
    get hottest(): District | null {
        let best: District | null = null;

        for (const cell of this.cells.values()) {
            if (cell.heat > 0.1 && (!best || cell.heat > best.heat)) {
                best = cell;
            }
        }

        return best;
    }
}
