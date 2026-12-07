import { findPath, roadCost } from "../settlement/navigation";
import { canTurn, doorOf, footprintAt, isOpen, TURNS, type Facing4 } from "../settlement/settlement";
import { tileLine, type Tile, type TileArea } from "../settlement/tiles";
import type { World } from "../settlement/world";
import { smooth } from "../world/math";
import { TILE } from "../world/worldgen";
import { cornerLift } from "./ground";

export type Tool =
    | { kind: "select" }
    | { kind: "build"; type: string }
    | { kind: "road"; tier: number }
    | { kind: "foundation"; tier: number }
    | { kind: "clear" }
    | { kind: "demolish" };

/** What to show on top of the world while a tool is in use, in world pixels as seen on screen. */
export interface Preview {
    /** Patches of ground, each given by its corners as x, y, x, y and so on. */
    fills: { corners: number[]; color: number; alpha: number }[];
    dots: { x: number; y: number; alpha: number }[];
    /** The picture of the building in hand, standing on level ground raised by the lift. */
    ghost: { type: string; facing: Facing4; x: number; footY: number; lift: number; alpha: number } | null;
    /** The side the building in hand will face: a line along it, and where the doorstep is. */
    front: { facing: Facing4; edge: number[]; x: number; y: number } | null;
    /** For something open all round, the line about the whole of its ground. */
    around: number[] | null;
}

/** How far from the cursor the grid is shown, in tiles. */
const GRID_REACH = 7;
const GHOST_RATE = 22;

const VALID = 0xbeeb82;
const INVALID = 0xdc5046;
const ROAD = 0xfbd975;
const CLEARING = 0xf3aa51;

function brush({ tx, ty }: Tile): Tile[] {
    return [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => ({ tx: tx + dx, ty: ty + dy })));
}

/** Turns pointer input into changes on the grid, and draws the preview for them. */
export class BuildTool {
    tool: Tool = { kind: "select" };
    /** Which way the building in hand will face. */
    facing: Facing4 = "s";
    /** Called with the name of a sound whenever something happens. */
    onEffect: (sound: string) => void = () => {};

    private hover: Tile | null = null;
    private last: Tile | null = null;
    private anchor: Tile | null = null;
    private route: Tile[] = [];
    /** Whether this stroke of the remove or clearing tool is calling orders off instead. */
    private keeping = false;
    private ghost: { x: number; y: number } | null = null;

    constructor(private world: () => World) {}

    get active() {
        return this.tool.kind !== "select";
    }

    /** Turns the building in hand a quarter way round. Returns whether it is one that turns. */
    turn(): boolean {
        if (this.tool.kind !== "build" || !canTurn(this.tool.type)) {
            return false;
        }

        this.facing = TURNS[(TURNS.indexOf(this.facing) + 1) % TURNS.length]!;
        this.ghost = null;

        return true;
    }

    select(tool: Tool) {
        this.tool = tool;
        this.cancel();
        this.ghost = null;
    }

    cancel() {
        this.anchor = null;
        this.route = [];
        this.last = null;
    }

    leave() {
        this.hover = null;
        this.ghost = null;
    }

    move(tile: Tile) {
        const changed = tile.tx !== this.hover?.tx || tile.ty !== this.hover.ty;

        this.hover = tile;

        if (changed && this.anchor) {
            this.drag(tile);
        }
    }

    /** Whether the stroke so far has changed anything, which decides whether a right click was a call-off or only putting the tool away. */
    changed = false;

    /** Whether the clearing or removing tool is in hand, which are the two that can call marks off. */
    get marking(): boolean {
        return this.tool.kind === "clear" || this.tool.kind === "demolish";
    }

    /** Begins a stroke. With `off` the stroke calls marks off instead of making them. */
    press(tile: Tile, off = false) {
        this.hover = tile;
        this.anchor = tile;
        this.last = tile;
        this.changed = false;

        const { settlement } = this.world();

        switch (this.tool.kind) {
            case "build": {
                const world = this.world();
                const area = footprintAt(this.tool.type, tile, this.facing);
                const built = world.place(this.tool.type, area, this.facing);

                if (!built && world.atLimit(this.tool.type)) {
                    world.log("Only one of those may stand at a time.", "bad");
                } else if (!built && !world.canAfford(this.tool.type)) {
                    world.log("Not enough materials for that yet.", "bad");
                } else if (!built && !world.inReach(area)) {
                    world.log("Too far out: build closer to what already stands.", "bad");
                }

                this.onEffect(built ? "place-building" : "ui-error");
                this.anchor = null;
                break;
            }

            case "road":
                this.route = settlement.canPave(tile.tx, tile.ty) ? [tile] : [];
                break;

            case "foundation":
            case "clear":
            case "demolish":
                // The left button always marks; the right button always calls off.
                this.keeping = off;
                this.drag(tile);
                break;
        }
    }

    release() {
        if (this.anchor && this.tool.kind === "road") {
            const ordered = this.world().order("road", this.route, this.tool.tier);

            if (ordered) {
                this.onEffect("place-road");
            } else if (!this.route.length) {
                this.onEffect("ui-error");
            }
        }

        this.cancel();
    }

    /**
     * The middle of the brush while calling clearing off. Pointing high up a tall
     * tree whose root is just out of reach, it settles a tile lower.
     */
    private aim(tile: Tile): Tile {
        const { tx, ty } = tile;
        const marked = (below: number) => this.world().isMarked({ tx, ty: ty + below });

        return !marked(0) && !marked(1) && marked(2) ? { tx, ty: ty + 1 } : tile;
    }

    private drag(tile: Tile) {
        const { settlement } = this.world();
        const stroke = tileLine(this.last ?? tile, tile);

        this.last = tile;

        if (this.tool.kind === "road") {
            const start = this.anchor!;
            const path = findPath(start, tile, roadCost(settlement), 6000);

            if (tile.tx === start.tx && tile.ty === start.ty) {
                this.route = [start];
            } else if (path) {
                // Over water or rock the last route that worked stays on offer.
                this.route = [start, ...path];
            }
        } else if (this.tool.kind === "foundation") {
            if (this.world().order("floor", stroke, this.tool.tier)) {
                this.onEffect("place-building");
            }
        } else if (this.tool.kind === "clear") {
            const changed = this.keeping
                ? this.world().unmark(stroke.flatMap((tile) => brush(this.aim(tile))))
                : this.world().mark(stroke.flatMap(brush));

            this.changed ||= !!changed;

            if (changed) {
                this.onEffect(this.keeping ? "ui-click" : "chop-wood");
            }
        } else if (this.tool.kind === "demolish") {
            const world = this.world();
            const change = ({ tx, ty }: Tile) => (this.keeping ? world.keep(tx, ty) : world.demolish(tx, ty));

            if (stroke.map(change).some(Boolean)) {
                this.changed = true;
                this.onEffect(this.keeping ? "ui-click" : "mine-stone");
            }
        }
    }

    /** Where a corner of the grid shows on screen. */
    private corner(tx: number, ty: number): [number, number] {
        return [tx * TILE, ty * TILE - cornerLift(this.world(), tx, ty)];
    }

    private fill(preview: Preview, area: TileArea, color: number, alpha = 0.45) {
        // Tile by tile, so that the patch follows the ground it lies on.
        for (let ty = area.ty; ty < area.ty + area.height; ty++) {
            for (let tx = area.tx; tx < area.tx + area.width; tx++) {
                const [left, top] = this.corner(tx, ty);
                const [right, other] = this.corner(tx + 1, ty);
                const [, far] = this.corner(tx + 1, ty + 1);
                const [, near] = this.corner(tx, ty + 1);
                // A hairline is left between neighbouring tiles of a footprint.
                const west = tx === area.tx ? 0.5 : 0;
                const east = tx === area.tx + area.width - 1 ? 0.5 : 0;
                const north = ty === area.ty ? 0.5 : 0;
                const south = ty === area.ty + area.height - 1 ? 0.5 : 0;

                preview.fills.push({
                    corners: [
                        left + west,
                        top + north,
                        right - east,
                        other + north,
                        right - east,
                        far - south,
                        left + west,
                        near - south,
                    ],
                    color,
                    alpha,
                });
            }
        }
    }

    /** The line about the whole of an area, following the ground. */
    private outlineOf({ tx, ty, width, height }: TileArea, glide: { x: number; y: number }): number[] {
        const along = (length: number) => Array.from({ length }, (_, step) => step);
        const corners: [number, number][] = [
            ...along(width).map((i): [number, number] => [tx + i, ty]),
            ...along(height).map((i): [number, number] => [tx + width, ty + i]),
            ...along(width).map((i): [number, number] => [tx + width - i, ty + height]),
            ...along(height).map((i): [number, number] => [tx, ty + height - i]),
        ];

        return corners.flatMap(([cx, cy]) => {
            const [x, y] = this.corner(cx, cy);

            return [x + glide.x, y + glide.y];
        });
    }

    /** Which side of a footprint the building in hand will face, and its doorstep. */
    private frontOf(type: string, area: TileArea, glide: { x: number; y: number }): Preview["front"] {
        const facing = this.facing;
        const sideways = facing === "w" || facing === "e";
        const length = sideways ? area.height : area.width;
        const edge: number[] = [];

        for (let step = 0; step <= length; step++) {
            const tx = sideways ? area.tx + (facing === "e" ? area.width : 0) : area.tx + step;
            const ty = sideways ? area.ty + step : area.ty + (facing === "s" ? area.height : 0);
            const [x, y] = this.corner(tx, ty);

            edge.push(x + glide.x, y + glide.y);
        }

        const door = doorOf({ ...area, id: 0, type, facing });
        const [left, top] = this.corner(door.tx, door.ty);
        const [, bottom] = this.corner(door.tx, door.ty + 1);

        return { facing, edge, x: left + TILE / 2 + glide.x, y: (top + bottom) / 2 + glide.y };
    }

    private addGrid(preview: Preview, center: Tile) {
        for (let dy = -GRID_REACH; dy <= GRID_REACH; dy++) {
            for (let dx = -GRID_REACH; dx <= GRID_REACH; dx++) {
                const strength = 1 - Math.hypot(dx, dy) / GRID_REACH;

                if (strength <= 0) {
                    continue;
                }

                const tx = center.tx + dx;
                const ty = center.ty + dy;

                const [x, y] = this.corner(tx, ty);

                preview.dots.push({ x, y, alpha: strength * 0.6 });
            }
        }
    }

    preview(time: number, delta: number): Preview | null {
        const hover = this.hover;

        if (!hover || !this.active) {
            return null;
        }

        const { settlement } = this.world();
        const cursor = { ...hover, width: 1, height: 1 };
        const preview: Preview = { fills: [], dots: [], ghost: null, front: null, around: null };

        this.addGrid(preview, hover);

        switch (this.tool.kind) {
            case "build": {
                const area = footprintAt(this.tool.type, hover, this.facing);

                const reached = this.world().inReach(area);

                for (let ty = area.ty; ty < area.ty + area.height; ty++) {
                    for (let tx = area.tx; tx < area.tx + area.width; tx++) {
                        const fine = reached && settlement.canBuildOn(tx, ty, this.tool.type);

                        this.fill(preview, { tx, ty, width: 1, height: 1 }, fine ? VALID : INVALID);
                    }
                }

                const target = {
                    x: (area.tx + area.width / 2) * TILE,
                    y: (area.ty + area.height) * TILE - 2,
                };

                // The ghost glides between tiles instead of jumping.
                this.ghost ??= target;
                this.ghost = {
                    x: smooth(this.ghost.x, target.x, GHOST_RATE, delta),
                    y: smooth(this.ghost.y, target.y, GHOST_RATE, delta),
                };
                preview.ghost = {
                    type: this.tool.type,
                    facing: this.facing,
                    x: this.ghost.x,
                    footY: this.ghost.y,
                    lift: cornerLift(
                        this.world(),
                        Math.round(this.ghost.x / TILE),
                        Math.round(this.ghost.y / TILE),
                    ),
                    alpha:
                        reached &&
                        settlement.canBuild(area, this.tool.type) &&
                        this.world().canAfford(this.tool.type)
                            ? 0.72 + Math.sin(time * 5) * 0.08
                            : 0.35,
                };

                const glide = { x: this.ghost.x - target.x, y: this.ghost.y - target.y };

                if (isOpen(this.tool.type)) {
                    preview.around = this.outlineOf(area, glide);
                } else if (canTurn(this.tool.type)) {
                    preview.front = this.frontOf(this.tool.type, area, glide);
                }

                break;
            }

            case "road": {
                const tiles = this.anchor ? this.route : [hover];

                for (const tile of tiles) {
                    const color = settlement.canPave(tile.tx, tile.ty) ? ROAD : INVALID;

                    this.fill(preview, { ...tile, width: 1, height: 1 }, color, 0.6);
                }

                const end = this.route.at(-1);

                if (this.anchor && (end?.tx !== hover.tx || end.ty !== hover.ty)) {
                    this.fill(preview, cursor, INVALID);
                }

                break;
            }

            case "foundation": {
                const wanted = settlement.wants("floor", this.tool.tier, hover.tx, hover.ty);

                this.fill(preview, cursor, wanted ? VALID : INVALID, 0.55);
                break;
            }

            case "clear": {
                const lifting = this.anchor ? this.keeping : false;
                const { tx, ty } = lifting ? this.aim(hover) : hover;

                this.fill(
                    preview,
                    { tx: tx - 1, ty: ty - 1, width: 3, height: 3 },
                    lifting ? VALID : CLEARING,
                    0.35,
                );
                break;
            }

            case "demolish": {
                const building = settlement.buildingAt(hover.tx, hover.ty);

                this.fill(preview, building ?? cursor, INVALID);
                break;
            }
        }

        return preview;
    }
}
