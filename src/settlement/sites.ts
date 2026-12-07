import { createRng, hashSeed, type Rng } from "../core/rng";
import type { Resource } from "../game/resources";
import { findPath, walkCost } from "./navigation";
import type { Tile } from "./tiles";
import type { World } from "./world";

/** Places out in the wild worth walking to. */
export type SiteKind = "ruin" | "barrow" | "camp" | "stones" | "grove" | "city" | "vault";

export interface Site {
    id: string;
    kind: SiteKind;
    tx: number;
    ty: number;
}

export const SITES: Record<SiteKind, { name: string; about: string; promise: string }> = {
    ruin: {
        name: "Fallen hall",
        about: "Dressed stone nobody here knows how to cut, half swallowed by the ground.",
        promise: "An artifact, stone, and something to learn",
    },
    barrow: {
        name: "Barrow",
        about: "A long mound with a stone door that stands a little open.",
        promise: "An artifact and raw Flux",
    },
    camp: {
        name: "Abandoned camp",
        about: "Somebody left in a hurry and never came back for any of it.",
        promise: "Wood and food",
    },
    stones: {
        name: "Standing stones",
        about: "A ring of marked stones. The marks mean something.",
        promise: "Much knowledge",
    },
    grove: {
        name: "Overgrown garden",
        about: "Beds gone wild, with things growing that nobody planted for years.",
        promise: "Seed of a crop you do not grow",
    },
    city: {
        name: "Buried city",
        about: "Streets of dressed stone going down into the earth, far bigger than any hall.",
        promise: "Much stone, wood and knowledge, and two artifacts",
    },
    vault: {
        name: "Sealed vault",
        about: "A door of metal nobody here could make, shut and humming faintly.",
        promise: "Raw Flux, knowledge and two artifacts",
    },
};

/** How far from camp an emptied place can be cleared away, and the work it takes. */
export const CLEARING_REACH = 90;
export const CLEARING_SECONDS = 32;

/** What is saved from carting a place away. */
export const SALVAGE: Record<SiteKind, { resource: "wood" | "stone"; amount: number }> = {
    ruin: { resource: "stone", amount: 14 },
    barrow: { resource: "stone", amount: 10 },
    stones: { resource: "stone", amount: 12 },
    camp: { resource: "wood", amount: 10 },
    grove: { resource: "wood", amount: 6 },
    city: { resource: "stone", amount: 30 },
    vault: { resource: "stone", amount: 12 },
};

export interface Haul {
    goods: Partial<Record<Resource, number>>;
    artifacts: number;
    /** Whether seed of an unfamiliar crop comes with it. */
    seed: boolean;
}

/** What a place yields. The same place always yields the same. */
export function haulOf(seed: string, site: Site): Haul {
    const rng = createRng(hashSeed(`${seed}:haul:${site.id}`));

    switch (site.kind) {
        case "ruin":
            return { goods: { stone: rng.int(14, 30), knowledge: rng.int(4, 8) }, artifacts: 1, seed: false };
        case "barrow":
            return { goods: { flux: rng.int(2, 5) }, artifacts: 1, seed: false };
        case "camp":
            return {
                goods: { wood: rng.int(20, 40), meat: rng.int(6, 14), berries: rng.int(8, 18) },
                artifacts: 0,
                seed: false,
            };
        case "stones":
            return { goods: { knowledge: rng.int(10, 18) }, artifacts: 0, seed: false };
        case "grove":
            return { goods: { berries: rng.int(14, 24) }, artifacts: 0, seed: true };
        case "city":
            return {
                goods: { stone: rng.int(40, 70), wood: rng.int(20, 40), knowledge: rng.int(14, 24) },
                artifacts: 2,
                seed: false,
            };
        case "vault":
            return { goods: { flux: rng.int(6, 12), knowledge: rng.int(10, 16) }, artifacts: 2, seed: false };
    }
}

/** Places promised to every world, by kind and how far out, so that no age is ever out of reach. */
const PROMISED: [SiteKind, number][] = [
    ["ruin", 38],
    ["camp", 34],
    ["barrow", 58],
    ["grove", 52],
    ["ruin", 72],
    ["city", 90],
    ["vault", 110],
];

/** The places only found far out. */
const GREAT: SiteKind[] = ["city", "city", "vault"];

/** Side of the country that may hold one more place, in tiles, and how far out they are scattered. */
const SPREAD = 36;
const FARTHEST = 6;

function standable(world: World, tile: Tile): boolean {
    return (
        world.terrain.at(tile.tx, tile.ty).level &&
        walkCost(world.settlement, "small")(tile.tx, tile.ty) !== Infinity
    );
}

/** A spot at about a distance from the village that a person can actually get to. */
function reachable(world: World, rng: Rng, distance: number): Tile | null {
    let tried = 0;

    for (let attempt = 0; attempt < 90 && tried < 6; attempt++) {
        const angle = rng.range(0, Math.PI * 2);
        const away = rng.range(distance - 4, distance + 6 + attempt * 0.2);
        const tile = {
            tx: Math.round(world.site.tx + Math.cos(angle) * away),
            ty: Math.round(world.site.ty + Math.sin(angle) * away),
        };

        if (standable(world, tile)) {
            tried++;

            if (findPath(world.site, tile, walkCost(world.settlement, "small"), 20000)) {
                return tile;
            }
        }
    }

    return null;
}

/** Everything worth finding in a world, grown from its seed. */
export function scatterSites(world: World): Site[] {
    const sites: Site[] = [];
    const rng = createRng(hashSeed(`${world.seed}:sites`));

    PROMISED.forEach(([kind, distance], index) => {
        const tile = reachable(world, rng, distance);

        if (tile) {
            sites.push({ id: `promised-${index}`, kind, ...tile });
        }
    });

    const kinds: SiteKind[] = ["ruin", "camp", "camp", "stones", "stones", "barrow", "grove"];

    for (let row = -FARTHEST; row <= FARTHEST; row++) {
        for (let column = -FARTHEST; column <= FARTHEST; column++) {
            const own = createRng(hashSeed(`${world.seed}:site:${column},${row}`));

            if (Math.hypot(column, row) < 1.9 || !own.chance(0.3)) {
                continue;
            }

            // The farthest country holds the great places.
            const great = Math.hypot(column, row) >= 2.4 && own.chance(0.35);

            const tile = {
                tx: world.site.tx + column * SPREAD + own.int(-12, 12),
                ty: world.site.ty + row * SPREAD + own.int(-12, 12),
            };

            // Only what lies on open ground: whether it can be reached shows when somebody tries.
            if (standable(world, tile)) {
                sites.push({
                    id: `${column},${row}`,
                    kind: great ? own.pick(GREAT) : own.pick(kinds),
                    ...tile,
                });
            }
        }
    }

    return sites;
}
