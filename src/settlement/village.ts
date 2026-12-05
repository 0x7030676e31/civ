import type { Rng } from "../core/rng";
import type { BiomeId } from "../content/biomes";
import { LEVEL_GROUND } from "../world/land";
import type { Clearing } from "../world/vegetation";
import { TILE, type WorldGen } from "../world/worldgen";
import { findPath, roadCost } from "./navigation";
import { doorOf, footprintOf, placementOf, type Settlement } from "./settlement";
import type { Tile } from "./tiles";

const BUILDABLE: BiomeId[] = ["grassland", "forest", "savanna", "steppe", "taiga"];
const WATER: BiomeId[] = ["lake", "shallows", "ocean", "deepOcean"];

/** The founding camp: building type and the top left tile of its footprint, from the centre. */
const LAYOUT: [string, number, number][] = [
    ["campfire", -1, 0],
    ["storehouse", 3, -3],
    ["hide-tent", -7, -3],
    ["hide-tent", -9, 2],
    ["hide-tent", -3, -5],
    ["woodpile", 7, -2],
    ["crop-plot", 4, 4],
    ["crop-plot", 9, 4],
];

/** Street items, placed on whatever road ends up nearest the wanted spot. */
const STREET: [string, number, number][] = [
    ["lantern", -3, 3],
    ["lantern", 2, 3],
];

/** The trodden ground around the campfire: corner tiles. */
const SQUARE = { left: -2, top: 1, right: 1, bottom: 2 };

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

function rateSite(gen: WorldGen, x: number, y: number): number {
    if (!isOpenSite(gen, x, y)) {
        return -Infinity;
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

    return Math.min(water, 3) * 2 + Math.min(woods, 8) + Math.min(mountains, 6) * 3.5;
}

/** Looks outward from the origin for open level land with water, woods and mountains nearby. */
export function findSite(gen: WorldGen): Tile {
    let best = { tx: 0, ty: 0, score: -Infinity };

    // The nearby area is compared for the best site. Rarely nothing there will do, and the search goes on.
    for (let radius = 0; radius < 260 || (best.score === -Infinity && radius < 1600); radius += 6) {
        const steps = Math.max(1, Math.floor((2 * Math.PI * radius) / 10));

        for (let step = 0; step < steps; step++) {
            const angle = (step / steps) * Math.PI * 2;
            const tx = Math.round(Math.cos(angle) * radius);
            const ty = Math.round(Math.sin(angle) * radius);
            const score = rateSite(gen, tx, ty) - radius * 0.02;

            if (score > best.score) {
                best = { tx, ty, score };
            }
        }
    }

    return { tx: best.tx, ty: best.ty };
}

/** The meadow around a founding site, which starts free of trees. */
export function siteClearing(site: Tile): Clearing {
    return { x: site.tx * TILE + 8, y: site.ty * TILE + 4, radiusX: 275, radiusY: 175 };
}

/** Builds as close to the wanted spot as the ground allows. */
function placeNear(settlement: Settlement, type: string, tx: number, ty: number) {
    const [width, height] = footprintOf(type);

    for (let radius = 0; radius <= 4; radius++) {
        for (let dy = -radius; dy <= radius; dy++) {
            for (let dx = -radius; dx <= radius; dx++) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) {
                    continue;
                }

                // Leave the row in front of the door free, so that every building can be reached.
                const area = { tx: tx + dx, ty: ty + dy, width, height };

                if (settlement.canBuild({ ...area, height: height + 1 }, type)) {
                    settlement.build(type, area);

                    return;
                }
            }
        }
    }
}

/** Puts a street item on the nearest paved tiles that have room for it. */
function placeOnStreet(settlement: Settlement, type: string, tx: number, ty: number) {
    const [width, height] = footprintOf(type);

    for (let radius = 0; radius <= 5; radius++) {
        for (let dy = -radius; dy <= radius; dy++) {
            for (let dx = -radius; dx <= radius; dx++) {
                const area = { tx: tx + dx, ty: ty + dy, width, height };

                // Doorways stay free, and the founders keep their lamps on the road itself.
                if (
                    settlement.isPaved(area.tx, area.ty) &&
                    !settlement.entrancesOnto(area.tx, area.ty).length &&
                    settlement.build(type, area)
                ) {
                    return;
                }
            }
        }
    }
}

/** Lays out the starting village on the grid, with a square and a path to every door. */
export function foundVillage(settlement: Settlement, site: Tile, rng: Rng) {
    for (const [type, dx, dy] of LAYOUT) {
        placeNear(settlement, type, site.tx + dx, site.ty + dy);
    }

    const square: Tile[] = [];

    for (let dy = SQUARE.top; dy <= SQUARE.bottom; dy++) {
        for (let dx = SQUARE.left; dx <= SQUARE.right; dx++) {
            square.push({ tx: site.tx + dx, ty: site.ty + dy });
        }
    }

    settlement.pave(square);

    const hub = { tx: site.tx, ty: site.ty + 2 };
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

    for (const [type, dx, dy] of STREET) {
        placeOnStreet(settlement, type, site.tx + dx, site.ty + dy);
    }
}
