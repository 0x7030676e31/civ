import type { Rng } from "../core/rng";
import type { BiomeId } from "../content/biomes";
import { LEVEL_GROUND } from "../world/land";
import type { Clearing } from "../world/vegetation";
import { TILE, type WorldGen } from "../world/worldgen";
import { findPath, roadCost } from "./navigation";
import { doorOf, footprintOf, placementOf, type Facing4, type Settlement } from "./settlement";
import type { Tile } from "./tiles";

const BUILDABLE: BiomeId[] = ["grassland", "forest", "savanna", "steppe", "taiga"];
const WATER: BiomeId[] = ["lake", "shallows", "ocean", "deepOcean"];

type Side = "n" | "e" | "s" | "w";

const SIDES: Record<Side, [number, number]> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };
const OPPOSITE: Record<Side, Side> = { n: "s", e: "w", s: "n", w: "e" };

/** Places about the hearth: where a building's corner goes, which way it looks and which sides it is on. */
const SLOTS = {
    north: { at: [-1, -7], facing: "s", sides: "n" },
    northWest: { at: [-8, -5], facing: "s", sides: "nw" },
    northEast: { at: [6, -5], facing: "s", sides: "ne" },
    west: { at: [-9, 0], facing: "e", sides: "w" },
    east: { at: [8, 0], facing: "w", sides: "e" },
    southWest: { at: [-8, 5], facing: "e", sides: "sw" },
    southEast: { at: [6, 5], facing: "w", sides: "se" },
} as const;

type Slot = keyof typeof SLOTS;

const STORE_SLOTS: Record<Side, Slot[]> = {
    w: ["west", "northWest", "southWest"],
    e: ["east", "northEast", "southEast"],
    n: ["northEast", "northWest", "north"],
    s: ["southEast", "southWest"],
};

const FIELDS: Record<Side, [number, number][]> = {
    n: [
        [-7, -12],
        [2, -12],
    ],
    s: [
        [-7, 9],
        [2, 9],
    ],
    e: [
        [13, -3],
        [13, 2],
    ],
    w: [
        [-17, -3],
        [-17, 2],
    ],
};

/** What lies each way from a site: how near the water comes, and how wooded it is. */
export function surveySite(gen: WorldGen, site: Tile) {
    const look = (side: Side) => {
        const [vx, vy] = SIDES[side];
        let water = Infinity;
        let woods = 0;

        for (let far = 8; far <= 44; far += 2) {
            for (let off = -Math.floor(far * 0.6); off <= far * 0.6; off += 4) {
                const tx = site.tx + vx * far + (vy ? off : 0);
                const ty = site.ty + vy * far + (vx ? off : 0);
                const fields = gen.fields(tx, ty);
                const biome = gen.classify(fields);

                if (WATER.includes(biome)) {
                    water = Math.min(water, far);
                } else {
                    woods += biome === "forest" || biome === "taiga" ? 1 : fields.grove > 0.12 ? 0.6 : 0;
                }
            }
        }

        return { side, water, woods };
    };

    const all = (Object.keys(SIDES) as Side[]).map(look);
    const wet = [...all].sort((a, b) => a.water - b.water)[0]!;
    const water = wet.water < 40 ? wet.side : null;
    const woods = all.filter((entry) => entry.side !== water).sort((a, b) => b.woods - a.woods)[0]!.side;
    const front: Side = water ?? OPPOSITE[woods];
    const open =
        (["e", "s", "w", "n"] as Side[]).find((side) => side === OPPOSITE[woods] && side !== front) ??
        (["e", "w", "s", "n"] as Side[]).find((side) => side !== front && side !== woods)!;

    return { water, woods, front, open };
}

/** How much a site is wanted for the water, the woods and the mountains near it. */
export interface Lean {
    water: number;
    woods: number;
    mountains: number;
}

const MEADOW: Lean = { water: 2, woods: 1, mountains: 3.5 };

/** Whether the whole village fits here on level, buildable ground. */
function isOpenSite(gen: WorldGen, x: number, y: number): boolean {
    // Coarse first, then every other tile, so that no stream slips between the samples.
    for (const step of [7, 2]) {
        for (let dy = -9; dy <= 9; dy += step) {
            for (let dx = -14; dx <= 17; dx += step) {
                const fields = gen.fields(x + dx, y + dy);

                if (!BUILDABLE.includes(gen.classify(fields)) || fields.elevation > LEVEL_GROUND) {
                    return false;
                }
            }
        }
    }

    return true;
}

interface Candidate {
    tx: number;
    ty: number;
    radius: number;
    water: number;
    woods: number;
    mountains: number;
}

/** What lies around an open site, or null where the village does not fit. */
function lookAround(gen: WorldGen, x: number, y: number, radius: number): Candidate | null {
    if (!isOpenSite(gen, x, y)) {
        return null;
    }

    let water = 0;
    let woods = 0;
    let mountains = 0;

    for (let i = 0; i < 16; i++) {
        const angle = (i / 16) * Math.PI * 2;
        const near = gen.biomeAt(x + Math.round(Math.cos(angle) * 22), y + Math.round(Math.sin(angle) * 15));
        const far = gen.biomeAt(x + Math.round(Math.cos(angle) * 34), y + Math.round(Math.sin(angle) * 24));

        water += WATER.includes(near) ? 1 : 0;
        woods += near === "forest" || near === "taiga" ? 1 : 0;
        mountains += far === "mountain" || near === "mountain" ? 1 : 0;
    }

    return { tx: x, ty: y, radius, water, woods, mountains };
}

const surveyed = new WeakMap<WorldGen, Candidate[]>();

/** Every open site near the origin. Rarely none will do, and the search goes on. */
function openSites(gen: WorldGen): Candidate[] {
    const known = surveyed.get(gen);

    if (known) {
        return known;
    }

    const found: Candidate[] = [];

    for (let radius = 0; radius < 260 || (!found.length && radius < 1600); radius += 6) {
        const steps = Math.max(1, Math.floor((2 * Math.PI * radius) / 10));

        for (let step = 0; step < steps; step++) {
            const angle = (step / steps) * Math.PI * 2;
            const site = lookAround(
                gen,
                Math.round(Math.cos(angle) * radius),
                Math.round(Math.sin(angle) * radius),
                radius,
            );

            if (site) {
                found.push(site);
            }
        }
    }

    surveyed.set(gen, found);

    return found;
}

/** How far apart two different lands are kept, in tiles. */
const APART = 45;

/**
 * Looks outward from the origin for open level land with the water, woods and mountains the
 * lean asks for. Land near any in `avoid` is passed over, so that each kind has a place of its own.
 */
export function findSite(gen: WorldGen, lean: Lean = MEADOW, avoid: Tile[] = []): Tile {
    let best: { tx: number; ty: number; score: number } = { tx: 0, ty: 0, score: -Infinity };

    for (const site of openSites(gen)) {
        if (avoid.some((other) => Math.hypot(other.tx - site.tx, other.ty - site.ty) < APART)) {
            continue;
        }

        const score =
            Math.min(site.water, lean.water > 2 ? 10 : 3) * lean.water +
            Math.min(site.woods, 8) * lean.woods +
            Math.min(site.mountains, 6) * lean.mountains -
            site.radius * 0.02;

        if (score > best.score) {
            best = { tx: site.tx, ty: site.ty, score };
        }
    }

    // Where every place was passed over, the best of them all will do.
    return best.score === -Infinity && avoid.length ? findSite(gen, lean) : { tx: best.tx, ty: best.ty };
}

/** The meadow around a founding site, which starts free of trees. */
export function siteClearing(site: Tile): Clearing {
    return { x: site.tx * TILE + 8, y: site.ty * TILE + 4, radiusX: 275, radiusY: 175 };
}

/** Builds as close to the wanted spot as the ground allows, leaving its doorstep free. */
export function placeNear(
    settlement: Settlement,
    type: string,
    tx: number,
    ty: number,
    facing: Facing4 = "s",
) {
    const [width, height] = footprintOf(type, facing);

    for (let radius = 0; radius <= 4; radius++) {
        for (let dy = -radius; dy <= radius; dy++) {
            for (let dx = -radius; dx <= radius; dx++) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) {
                    continue;
                }

                const area = { tx: tx + dx, ty: ty + dy, width, height };
                const door = doorOf({ ...area, id: 0, type, facing });
                const step = { tx: door.tx, ty: door.ty, width: 1, height: 1 };

                if (
                    settlement.canBuild(area, type) &&
                    (placementOf(type) !== "foundation" || settlement.canBuild(step, type))
                ) {
                    return settlement.build(type, area, undefined, facing);
                }
            }
        }
    }

    return null;
}

/**
 * Lays out the starting camp to suit the land. The hearth is the middle of it and
 * the homes stand about it, looking in. The camp opens towards water where there
 * is any, the stores go on the side of the woods and the fields on the open side.
 */
export function foundVillage(settlement: Settlement, site: Tile, rng: Rng) {
    const gen = settlement.terrain.gen;
    const { woods, front, open } = surveySite(gen, site);
    const at = (dx: number, dy: number) => ({ tx: site.tx + dx, ty: site.ty + dy });
    const put = (type: string, dx: number, dy: number, facing: Facing4 = "s") =>
        placeNear(settlement, type, site.tx + dx, site.ty + dy, facing);

    put("campfire", -1, 0);

    // Seats on every side of the fire but the one the camp opens to.
    const seats: Record<Side, [number, number, Facing4]> = {
        n: [-1, -2, "s"],
        s: [0, 3, "n"],
        w: [-3, 0, "e"],
        e: [3, 0, "w"],
    };

    for (const side of (Object.keys(seats) as Side[]).filter((side) => side !== front)) {
        put("log-seat", ...seats[side]);
    }

    const free = (slot: Slot) => !SLOTS[slot].sides.includes(front);
    const store = STORE_SLOTS[woods].find(free) ?? (Object.keys(SLOTS) as Slot[]).find(free)!;
    const [sx, sy] = SLOTS[store].at;
    const storehouse = put("storehouse", sx, sy, SLOTS[store].facing);

    if (storehouse) {
        const [vx, vy] = SIDES[woods];

        put("woodpile", sx + vx * 5, sy + vy * 4 + (vx ? 0 : 0));
    }

    const homes = (Object.keys(SLOTS) as Slot[]).filter((slot) => free(slot) && slot !== store).slice(0, 3);

    for (const slot of homes) {
        const [dx, dy] = SLOTS[slot].at;

        put("hide-tent", dx, dy, SLOTS[slot].facing);
    }

    for (const [dx, dy] of FIELDS[open]) {
        put("crop-plot", dx, dy);
    }

    // The trodden ground about the hearth.
    const plaza: Tile[] = [];

    for (let dy = -3; dy <= 5; dy++) {
        for (let dx = -5; dx <= 5; dx++) {
            if ((dx / 4.6) ** 2 + ((dy - 0.7) / 3.4) ** 2 <= 1) {
                plaza.push(at(dx, dy));
            }
        }
    }

    settlement.pave(plaza);

    const [fx, fy] = SIDES[front];
    const hub = at(fx * 4, fy < 0 ? -2 : fy > 0 ? 4 : 1);
    const doors = [...settlement.buildings.values()]
        .filter((building) => placementOf(building.type) === "foundation")
        .map(doorOf)
        .sort((a, b) => Math.hypot(a.tx - hub.tx, a.ty - hub.ty) - Math.hypot(b.tx - hub.tx, b.ty - hub.ty));

    for (const door of rng.chance(0.5) ? doors : doors.reverse()) {
        const route = findPath(hub, door, roadCost(settlement));

        if (route) {
            settlement.pave([hub, ...route]);
        }
    }

    for (const store of settlement.finished("storehouse")) {
        store.store = { level: 1, goods: ["grain"] };
    }

    // A short way out on the side the camp opens to, between two lamps. No road is laid beyond them.
    const gate = at(fx * 7, fy < 0 ? -5 : fy > 0 ? 7 : 1);
    const way = findPath(hub, gate, roadCost(settlement));

    if (way) {
        settlement.pave([hub, ...way]);
    }

    for (const side of [-1, 1]) {
        for (let off = 1; off <= 3; off++) {
            const spot = { tx: gate.tx + (fy ? side * off : 0), ty: gate.ty + (fx ? side * off : 0) };

            if (
                settlement.hasPathBy(spot.tx, spot.ty) &&
                settlement.build("lantern", { ...spot, width: 1, height: 1 })
            ) {
                break;
            }
        }
    }
}

/** An extra home near the camp for kin who arrive with the founders, with a path to its door. */
export function addHome(settlement: Settlement, site: Tile, dx: number, dy: number) {
    const home = placeNear(settlement, "hide-tent", site.tx + dx, site.ty + dy);

    if (!home) {
        return;
    }

    const route = findPath({ tx: site.tx, ty: site.ty + 4 }, doorOf(home), roadCost(settlement));

    if (route) {
        settlement.pave([{ tx: site.tx, ty: site.ty + 4 }, ...route]);
    }
}
