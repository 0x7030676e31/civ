import { hash01 } from "../core/rng";
import { clamp, lerp } from "./math";
import type { Noise2D } from "./noise";

/**
 * Rivers and lakes as a drainage network. A jittered grid of points covers the
 * world; every point drains to the neighbour with the steepest way down, and the
 * water gathered from upstream decides where a river appears and how wide it is.
 * Since water only ever goes downhill, rivers have sources, join one another and
 * end in the sea, or fill a lake where there is no way out.
 *
 * Everything is a pure function of the seed, computed only where it is looked at.
 */

/** Distance between drainage points, in tiles. */
const SPACING = 22;
/** How far upstream gathered water is followed. */
const REACH = 20;
/** Gathered water needed before a river shows, and before a basin holds a lake. */
const RIVER_FLOW = 1.9;
const LAKE_FLOW = 1.1;
/** Share of gentle river points that widen into a lake, and of damp dry points that hold a pond. */
const COURSE_LAKES = 0.17;
const PONDS = 0.13;
/** Points above this height are too high for springs. */
const SPRING_LINE = 0.72;
/** Straight pieces per river curve. */
const PIECES = 7;

/** Distance beyond the water's edge over which the land is shaped by it, in tiles. */
export const VALLEY = 6;

export interface Drainage {
    /** The height water flows down. Negative means open sea. */
    height(x: number, y: number): number;
    /** Water that falls on a point, around 0.3 to 1.3. */
    rain(x: number, y: number): number;
    /** Shapes the shores of lakes. */
    shore: Noise2D;
}

export interface Fresh {
    /** Tiles inside the water's edge; negative outside, down to -VALLEY. */
    flow: number;
    /** 1 in a lake, 0 in running water. */
    still: number;
    /** Elevation of the water surface nearby. */
    level: number;
}

interface Point {
    column: number;
    row: number;
    x: number;
    y: number;
    height: number;
    /** Undefined until first asked for. */
    down?: Point | null;
}

/** A straight piece of river with its width and surface height at both ends. */
interface Piece {
    ax: number;
    ay: number;
    bx: number;
    by: number;
    wa: number;
    wb: number;
    la: number;
    lb: number;
}

interface Lake {
    x: number;
    y: number;
    radius: number;
    level: number;
}

interface Nearby {
    pieces: Piece[];
    lakes: Lake[];
}

interface End {
    x: number;
    y: number;
    width: number;
    level: number;
}

const midway = (a: End, b: End): End => ({
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    width: (a.width + b.width) / 2,
    level: (a.level + b.level) / 2,
});

/** A smooth curve from `from` to `to`, bending towards `bend`, cut into straight pieces. */
function curve(from: End, bend: End, to: End): Piece[] {
    const pieces: Piece[] = [];
    let previous = from;

    for (let step = 1; step <= PIECES; step++) {
        const t = step / PIECES;
        const mix = (a: number, b: number, c: number) => lerp(lerp(a, b, t), lerp(b, c, t), t);
        const next = {
            x: mix(from.x, bend.x, to.x),
            y: mix(from.y, bend.y, to.y),
            width: lerp(from.width, to.width, t),
            level: lerp(from.level, to.level, t),
        };

        pieces.push({
            ax: previous.x,
            ay: previous.y,
            bx: next.x,
            by: next.y,
            wa: previous.width,
            wb: next.width,
            la: previous.level,
            lb: next.level,
        });
        previous = next;
    }

    return pieces;
}

export class Hydrology {
    private points = new Map<string, Point>();
    private gathered = new Map<string, number>();
    private courses = new Map<string, Piece[]>();
    private cells = new Map<string, Nearby>();

    constructor(
        private seed: number,
        private land: Drainage,
    ) {}

    private point(column: number, row: number): Point {
        const key = `${column},${row}`;
        let point = this.points.get(key);

        if (!point) {
            const x = (column + 0.2 + hash01(column, row, this.seed ^ 0x71) * 0.6) * SPACING;
            const y = (row + 0.2 + hash01(column, row, this.seed ^ 0x72) * 0.6) * SPACING;

            point = { column, row, x, y, height: this.land.height(x, y) };
            this.points.set(key, point);
        }

        return point;
    }

    /** Where the water of a point goes. Null for the sea and for the bottom of a basin. */
    private down(point: Point): Point | null {
        if (point.down !== undefined) {
            return point.down;
        }

        let best: Point | null = null;

        // Basins with no lower neighbour look one ring further, and spill over a low rim.
        for (let ring = 1; ring <= 2 && !best && point.height >= 0; ring++) {
            let steepest = 0;

            for (let dy = -ring; dy <= ring; dy++) {
                for (let dx = -ring; dx <= ring; dx++) {
                    if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) {
                        continue;
                    }

                    const other = this.point(point.column + dx, point.row + dy);
                    const slope =
                        (point.height - other.height) / Math.hypot(other.x - point.x, other.y - point.y);

                    if (slope > steepest) {
                        steepest = slope;
                        best = other;
                    }
                }
            }
        }

        point.down = best;

        return best;
    }

    /** The points whose water arrives here. They all lie within two grid steps. */
    private feeders(point: Point): Point[] {
        const feeders: Point[] = [];

        for (let dy = -2; dy <= 2; dy++) {
            for (let dx = -2; dx <= 2; dx++) {
                if (!dx && !dy) {
                    continue;
                }

                const other = this.point(point.column + dx, point.row + dy);

                if (other.height > point.height && this.down(other) === point) {
                    feeders.push(other);
                }
            }
        }

        return feeders;
    }

    private water(point: Point, reach = REACH): number {
        const key = `${point.column},${point.row},${reach}`;
        let total = this.gathered.get(key);

        if (total === undefined) {
            total = this.land.rain(point.x, point.y);

            if (reach > 0) {
                for (const feeder of this.feeders(point)) {
                    total += this.water(feeder, reach - 1);
                }
            }

            this.gathered.set(key, total);
        }

        return total;
    }

    private isRiver(point: Point): boolean {
        return (
            point.height >= 0 &&
            point.height < SPRING_LINE &&
            this.down(point) !== null &&
            this.water(point) >= RIVER_FLOW
        );
    }

    private end(point: Point): End {
        const flow = Math.max(0, this.water(point) - RIVER_FLOW);

        return {
            x: point.x,
            y: point.y,
            width: clamp(0.55 + Math.sqrt(flow) * 0.22, 0.55, 2.2),
            level: Math.max(0.004, point.height),
        };
    }

    /** The stretch of river belonging to one point: from halfway upstream to halfway downstream. */
    private course(point: Point): Piece[] {
        const key = `${point.column},${point.row}`;
        let pieces = this.courses.get(key);

        if (pieces) {
            return pieces;
        }

        pieces = [];

        if (this.isRiver(point)) {
            const target = this.down(point)!;
            const here = this.end(point);
            const carriesOn = this.isRiver(target);
            const there: End = carriesOn
                ? this.end(target)
                : {
                      x: target.x,
                      y: target.y,
                      // Rivers open out where they reach the sea.
                      width: here.width * (target.height < 0 ? 1.8 : 1),
                      level: Math.max(0.004, target.height),
                  };
            const leaving = midway(here, there);
            const feeders = this.feeders(point).filter((feeder) => this.isRiver(feeder));

            if (!feeders.length) {
                const spring = { ...here, width: 0.12 };

                pieces.push(...curve(spring, midway(spring, leaving), leaving));
            }

            for (const feeder of feeders) {
                pieces.push(...curve(midway(this.end(feeder), here), here, leaving));
            }

            // The last stretch runs all the way into the sea or lake.
            if (!carriesOn) {
                pieces.push(...curve(leaving, midway(leaving, there), there));
            }
        }

        this.courses.set(key, pieces);

        return pieces;
    }

    /**
     * Lakes fill basins with no way out. Rivers also widen into one on some gentle
     * stretches, and damp lowlands hold the odd pond.
     */
    private lake(point: Point): Lake | null {
        if (point.height < 0) {
            return null;
        }

        const water = this.water(point);
        const chance = hash01(point.column, point.row, this.seed ^ 0x73);
        const target = this.down(point);
        let radius = 0;

        if (!target) {
            radius = water >= LAKE_FLOW ? 1.8 + Math.sqrt(water) * 1.4 : 0;
        } else if (this.isRiver(point)) {
            const gentle = target.height >= 0 && point.height - target.height < 0.09;

            radius = gentle && chance < COURSE_LAKES ? 2.6 + Math.sqrt(water) * 1.05 : 0;
        } else if (point.height < 0.38 && this.land.rain(point.x, point.y) > 0.66 && chance < PONDS) {
            radius = 2.6 + chance * 30;
        }

        if (!radius) {
            return null;
        }

        return {
            x: point.x,
            y: point.y,
            radius: clamp(radius, 3, 9.5),
            level: Math.max(0.004, point.height),
        };
    }

    /** Everything that can matter inside one grid cell. */
    private nearby(column: number, row: number): Nearby {
        const key = `${column},${row}`;
        let nearby = this.cells.get(key);

        if (nearby) {
            return nearby;
        }

        nearby = { pieces: [], lakes: [] };

        const left = column * SPACING;
        const top = row * SPACING;

        for (let dy = -3; dy <= 3; dy++) {
            for (let dx = -3; dx <= 3; dx++) {
                const point = this.point(column + dx, row + dy);

                for (const piece of this.course(point)) {
                    const margin = Math.max(piece.wa, piece.wb) + VALLEY;

                    if (
                        Math.max(piece.ax, piece.bx) > left - margin &&
                        Math.min(piece.ax, piece.bx) < left + SPACING + margin &&
                        Math.max(piece.ay, piece.by) > top - margin &&
                        Math.min(piece.ay, piece.by) < top + SPACING + margin
                    ) {
                        nearby.pieces.push(piece);
                    }
                }

                const lake = Math.abs(dx) <= 1 && Math.abs(dy) <= 1 ? this.lake(point) : null;

                if (lake) {
                    nearby.lakes.push(lake);
                }
            }
        }

        this.cells.set(key, nearby);

        return nearby;
    }

    sample(x: number, y: number, out: Fresh): Fresh {
        const { pieces, lakes } = this.nearby(Math.floor(x / SPACING), Math.floor(y / SPACING));
        let flow = -VALLEY;
        // The surface height is a weighted blend of all water nearby: picking one would leave a cliff.
        let weights = 0;
        let levels = 0;
        let standing = 0;

        const add = (inside: number, level: number, still: number) => {
            const weight = Math.exp(inside * 2.5);

            weights += weight;
            levels += level * weight;
            standing += still * weight;
        };

        for (const piece of pieces) {
            const dx = piece.bx - piece.ax;
            const dy = piece.by - piece.ay;
            const along = clamp(((x - piece.ax) * dx + (y - piece.ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
            const offX = x - piece.ax - dx * along;
            const offY = y - piece.ay - dy * along;
            const inside = lerp(piece.wa, piece.wb, along) - Math.sqrt(offX * offX + offY * offY);

            if (inside > -VALLEY) {
                flow = Math.max(flow, inside);
                add(inside, lerp(piece.la, piece.lb, along), 0);
            }
        }

        for (const lake of lakes) {
            const distance = Math.hypot(x - lake.x, (y - lake.y) * 1.25);

            if (distance > lake.radius * 1.5 + VALLEY) {
                continue;
            }

            const ragged =
                1 + this.land.shore(x / 7, y / 7) * 0.28 + this.land.shore(x / 3 + 40, y / 3) * 0.07;
            const inside = lake.radius * ragged - distance;

            if (inside > -VALLEY) {
                // Where a river meets its lake the two shapes melt into one another.
                const presence = clamp((Math.min(inside, flow) + VALLEY) / 2, 0, 1);
                const overlap = (Math.max(0, 1.2 - Math.abs(inside - flow)) / 1.2) * presence;

                flow = Math.max(inside, flow) + overlap * overlap * 0.3;
                add(inside, lake.level, 1);
            }
        }

        out.flow = flow;
        out.level = weights ? levels / weights : 0;
        out.still = weights ? standing / weights : 0;

        return out;
    }
}
