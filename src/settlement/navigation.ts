import { isTree } from "../world/vegetation";
import { TILE } from "../world/worldgen";
import type { Settlement } from "./settlement";
import { tileKey, type Tile } from "./tiles";

/** Large animals cannot push through dense forest; everyone else just slows down. */
export type Size = "small" | "large";

/** Trees in the surrounding 3x3 tiles from which a forest counts as dense. */
const DENSE_FOREST = 9;

const ROAD_COST = 0.7;
const TREE_COST = 0.55;
const HILL_COST = 0.35;

const NEIGHBOURS = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
] as const;

/** Cost of stepping onto a tile. Infinity means it cannot be entered. */
export type CostOf = (tx: number, ty: number) => number;

export function standingTrees(settlement: Settlement, tx: number, ty: number): number {
    let count = 0;

    for (const plant of settlement.terrain.at(tx, ty).plants) {
        if (isTree(plant.kind) && !settlement.isRemoved(plant)) {
            count++;
        }
    }

    return count;
}

function isDenseForest(settlement: Settlement, tx: number, ty: number): boolean {
    let trees = 0;

    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
            trees += standingTrees(settlement, tx + dx, ty + dy);
        }
    }

    return trees >= DENSE_FOREST;
}

export function walkCost(settlement: Settlement, size: Size): CostOf {
    return (tx, ty) => {
        const terrain = settlement.terrain.at(tx, ty);

        if (terrain.water || terrain.steep || settlement.obstacleAt(tx, ty)) {
            return Infinity;
        }

        if (settlement.isPaved(tx, ty)) {
            return ROAD_COST;
        }

        if (size === "large" && isDenseForest(settlement, tx, ty)) {
            return Infinity;
        }

        return 1 + standingTrees(settlement, tx, ty) * TREE_COST + (terrain.level ? 0 : HILL_COST);
    };
}

/** Cost used to route a new road: follow existing ones, prefer open level ground. */
export function roadCost(settlement: Settlement): CostOf {
    return (tx, ty) => {
        if (!settlement.canPave(tx, ty)) {
            return Infinity;
        }

        if (settlement.isPaved(tx, ty)) {
            return 0.6;
        }

        return 1 + standingTrees(settlement, tx, ty) * 0.2 + (settlement.terrain.at(tx, ty).level ? 0 : 0.8);
    };
}

interface Node extends Tile {
    cost: number;
    priority: number;
    parent: Node | null;
}

/** A small binary heap ordered by priority. */
class Queue {
    private items: Node[] = [];

    get size() {
        return this.items.length;
    }

    push(node: Node) {
        const items = this.items;
        let index = items.push(node) - 1;

        while (index > 0) {
            const parent = (index - 1) >> 1;

            if (items[parent]!.priority <= node.priority) {
                break;
            }

            items[index] = items[parent]!;
            index = parent;
        }

        items[index] = node;
    }

    pop(): Node {
        const items = this.items;
        const first = items[0]!;
        const last = items.pop()!;

        if (items.length) {
            let index = 0;

            for (;;) {
                let child = index * 2 + 1;

                if (child >= items.length) {
                    break;
                }

                if (child + 1 < items.length && items[child + 1]!.priority < items[child]!.priority) {
                    child++;
                }

                if (items[child]!.priority >= last.priority) {
                    break;
                }

                items[index] = items[child]!;
                index = child;
            }

            items[index] = last;
        }

        return first;
    }
}

function octile(a: Tile, b: Tile): number {
    const dx = Math.abs(a.tx - b.tx);
    const dy = Math.abs(a.ty - b.ty);

    return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
}

/** The most tiles a closed-in spot may have and still be spotted cheaply. */
const POCKET = 160;

/**
 * Whether a target sits in a small enclosed space that does not include the start.
 * Looking from the target's side finds that out far sooner than a search that
 * wanders the whole countryside first.
 */
function isShutIn(from: Tile, to: Tile, costOf: CostOf): boolean {
    const seen = new Set([tileKey(to.tx, to.ty)]);
    const queue = [to];

    for (let next = 0; next < queue.length; next++) {
        const { tx, ty } = queue[next]!;

        if (tx === from.tx && ty === from.ty) {
            return false;
        }

        for (const [dx, dy] of NEIGHBOURS.slice(0, 4)) {
            const key = tileKey(tx + dx, ty + dy);

            if (!seen.has(key) && costOf(tx + dx, ty + dy) !== Infinity) {
                if (seen.size >= POCKET) {
                    return false;
                }

                seen.add(key);
                queue.push({ tx: tx + dx, ty: ty + dy });
            }
        }
    }

    return true;
}

/**
 * A* over tiles in eight directions, never cutting past a blocked corner. Returns
 * the tiles after `from` up to and including `to`, or null if none was found
 * within the search budget.
 */
export function findPath(from: Tile, to: Tile, costOf: CostOf, budget = 2500): Tile[] | null {
    if (costOf(to.tx, to.ty) === Infinity || (budget > 1000 && isShutIn(from, to, costOf))) {
        return null;
    }

    const open = new Queue();
    const best = new Map<number, number>([[tileKey(from.tx, from.ty), 0]]);

    open.push({ ...from, cost: 0, priority: 0, parent: null });

    for (let expanded = 0; open.size && expanded < budget; expanded++) {
        const node = open.pop();

        if (node.tx === to.tx && node.ty === to.ty) {
            const path: Tile[] = [];

            for (let step: Node | null = node; step?.parent; step = step.parent) {
                path.push({ tx: step.tx, ty: step.ty });
            }

            return path.reverse();
        }

        for (const [dx, dy] of NEIGHBOURS) {
            const tx = node.tx + dx;
            const ty = node.ty + dy;
            const enter = costOf(tx, ty);

            if (enter === Infinity) {
                continue;
            }

            if (
                dx &&
                dy &&
                (costOf(node.tx + dx, node.ty) === Infinity || costOf(node.tx, node.ty + dy) === Infinity)
            ) {
                continue;
            }

            const cost = node.cost + enter * (dx && dy ? Math.SQRT2 : 1);
            const key = tileKey(tx, ty);

            if (cost >= (best.get(key) ?? Infinity)) {
                continue;
            }

            best.set(key, cost);
            open.push({ tx, ty, cost, priority: cost + octile({ tx, ty }, to) * ROAD_COST, parent: node });
        }
    }

    return null;
}

/** Offsets within a tile that a walker may aim for, in pixels from its centre. */
const GAPS = [
    [0, 0],
    [-5, -4],
    [5, -4],
    [-5, 4],
    [5, 4],
] as const;

/** The point to walk through on a tile: between the trunks if trees stand on it. */
export function waypoint(settlement: Settlement, tx: number, ty: number): { x: number; y: number } {
    const x = (tx + 0.5) * TILE;
    const y = (ty + 0.5) * TILE;
    const trunks = settlement.terrain.at(tx, ty).plants.filter((plant) => !settlement.isRemoved(plant));

    if (!trunks.length || settlement.isPaved(tx, ty)) {
        return { x, y };
    }

    let best = { x, y };
    let room = -1;

    for (const [dx, dy] of GAPS) {
        const nearest = Math.min(...trunks.map((trunk) => Math.hypot(trunk.x - x - dx, trunk.y - y - dy)));

        if (nearest > room) {
            room = nearest;
            best = { x: x + dx, y: y + dy };
        }
    }

    return best;
}
