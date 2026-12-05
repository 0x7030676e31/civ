import { ROAD_PACE } from "../game/resources";
import { smooth } from "../world/math";
import { findPath, walkCost, waypoint, type Size } from "./navigation";
import { searchOutward } from "./search";
import type { Settlement } from "./settlement";
import { tileCenter, tileOf, type Tile } from "./tiles";

export type Facing = "down" | "up" | "side";

/** How quickly a walker changes pace and turns, for exponential smoothing. */
const PACE_RATE = 8;
const TURN_RATE = 10;

/** Anything that moves over the ground along tile paths. */
export class Walker {
    x: number;
    y: number;
    facing: Facing = "down";
    /** Mirrors side views of people, who also have front and back views. */
    flip = false;
    /** Mirrors animals, which only have a side view, so it holds while they walk up or down. */
    flipX = false;
    /** Current speed as a share of top speed, eased towards what the ground allows. */
    pace = 0;
    /** Seconds of walking animation played. It only ever moves forward, at a rate set by the pace. */
    gait = 0;
    /** What the weather allows: shares of normal speed on open and on paved ground. */
    footing = { pace: 1, pavedPace: 1 };
    /** For gaits that do not move evenly, such as hopping: how far each moment of the cycle carries. */
    stride: (gait: number) => number = () => 1;

    private path: { x: number; y: number; tile: Tile }[] = [];
    /** Making its way out from under something that was built over it. */
    private escaping = false;
    private headingX = 0;
    private headingY = 1;

    constructor(
        start: { x: number; y: number },
        readonly speed: number,
        readonly size: Size,
    ) {
        this.x = start.x;
        this.y = start.y;
    }

    get moving() {
        return this.path.length > 0;
    }

    get tile(): Tile {
        return tileOf(this.x, this.y);
    }

    stop() {
        this.path = [];
        this.escaping = false;
    }

    /** Turns to look at a spot in the world. */
    lookAt(x: number, y: number) {
        const dx = x - this.x;
        const dy = y - this.y;

        if (Math.abs(dx) >= Math.abs(dy) * 0.7) {
            this.facing = "side";
            this.flip = dx < 0;
        } else {
            this.facing = dy < 0 ? "up" : "down";
            this.flip = false;
        }

        this.flipX = dx < 0;
        this.headingX = this.facing === "side" ? Math.sign(dx) : 0;
        this.headingY = this.facing === "side" ? 0 : Math.sign(dy);
    }

    /** Plans a route to a tile. Returns false if it cannot be reached. */
    goTo(settlement: Settlement, target: Tile, budget?: number): boolean {
        const tiles = findPath(this.tile, target, walkCost(settlement, this.size), budget);

        if (!tiles?.length) {
            return false;
        }

        this.path = tiles.map((tile) => ({ ...waypoint(settlement, tile.tx, tile.ty), tile }));
        this.escaping = false;

        return true;
    }

    /** Heads for the nearest open tile if a building now stands where this walker is. */
    private escape(settlement: Settlement) {
        const here = this.tile;

        if (this.escaping || !settlement.obstacleAt(here.tx, here.ty)) {
            return;
        }

        const costOf = walkCost(settlement, "small");
        const out = searchOutward(here, 12, (tile) => (costOf(tile.tx, tile.ty) === Infinity ? null : tile));

        if (out) {
            this.path = [{ ...tileCenter(out.tx, out.ty), tile: out }];
            this.escaping = true;
        }
    }

    update(settlement: Settlement, delta: number) {
        this.escape(settlement);

        const next = this.path[0];

        if (!next) {
            this.pace = smooth(this.pace, 0, PACE_RATE, delta);

            return;
        }

        const costOf = walkCost(settlement, this.size);

        // Something may have been built across the route since it was planned.
        if (costOf(next.tile.tx, next.tile.ty) === Infinity) {
            this.stop();

            return;
        }

        const here = this.tile;
        const cost = costOf(here.tx, here.ty);
        const weather = settlement.isPaved(here.tx, here.ty) ? this.footing.pavedPace : this.footing.pace;
        // Only people make use of a good surface.
        const road = this.size === "small" ? ROAD_PACE[settlement.roadTier(here.tx, here.ty)]! : 1;
        const ease = (cost === Infinity ? 1 : 1 / Math.max(0.75, Math.min(2.6, cost))) * weather * road;

        this.pace = smooth(this.pace, ease, PACE_RATE, delta);
        this.gait += delta * (0.45 + this.pace * 0.55);

        const dx = next.x - this.x;
        const dy = next.y - this.y;
        const distance = Math.hypot(dx, dy);
        const step = this.speed * this.pace * this.stride(this.gait) * delta;

        if (distance <= Math.max(step, 0.5)) {
            this.x = next.x;
            this.y = next.y;
            this.path.shift();
            this.escaping &&= this.path.length > 0;

            return;
        }

        this.x += (dx / distance) * step;
        this.y += (dy / distance) * step;
        this.face(dx / distance, dy / distance, delta);
    }

    /** Turns the sprite towards the way it is going, without flickering on zig-zags. */
    private face(x: number, y: number, delta: number) {
        this.headingX = smooth(this.headingX, x, TURN_RATE, delta);
        this.headingY = smooth(this.headingY, y, TURN_RATE, delta);

        if (Math.abs(this.headingX) > 0.2) {
            this.flipX = this.headingX < 0;
        }

        // A margin in favour of the current view stops diagonal walkers from flickering between two.
        const bias = this.facing === "side" ? 0.65 : 1.05;

        if (Math.abs(this.headingX) > Math.abs(this.headingY) * bias) {
            this.facing = "side";

            if (Math.abs(this.headingX) > 0.15) {
                this.flip = this.headingX < 0;
            }
        } else {
            this.facing = this.headingY < 0 ? "up" : "down";
            this.flip = false;
        }
    }
}
