import type { WeatherMode, TimeMode } from "../atmosphere/sky";
import { SEASONS, type Season } from "../content/palette";
import { LANDS, type SiteKind } from "../game/chronicle";
import type { Job } from "../game/jobs";
import { createRng, hashSeed, randomSeed } from "../core/rng";
import { TILE } from "../world/worldgen";
import { findPath, roadCost } from "./navigation";
import { tileCenter } from "./tiles";
import { doorOf, placementOf, type Facing4 } from "./settlement";
import { placeNear } from "./village";
import { World } from "./world";

export type Stage = "camp" | "village" | "town";

/** How a postcard is to be shown: the light, the weather, and the camera's slow drift. */
export interface Look {
    season: Season;
    time: TimeMode;
    weather: WeatherMode;
    /** Where the camera begins, in world pixels, and how it travels. */
    shot: { x: number; y: number; zoom: number; dx: number; dy: number };
}

export interface Postcard {
    world: World;
    look: Look;
    stage: Stage;
    seed: string;
}

/** What each stage adds around the camp, by distance from the fire in tiles. */
const GROWTH: Record<Exclude<Stage, "camp">, { type: string; dx: number; dy: number; facing?: Facing4 }[]> = {
    village: [
        { type: "round-hut", dx: -10, dy: -5 },
        { type: "round-hut", dx: 10, dy: -6 },
        { type: "round-hut", dx: -9, dy: 7 },
        { type: "round-hut", dx: 11, dy: 6 },
        { type: "hide-tent", dx: 0, dy: -10 },
        { type: "crop-plot", dx: -14, dy: 2 },
        { type: "crop-plot", dx: 15, dy: 0 },
        { type: "crop-plot", dx: 15, dy: 4 },
        { type: "granary", dx: 6, dy: -8 },
        { type: "market-stall", dx: 5, dy: -3 },
        { type: "cook-pot", dx: -2, dy: 2 },
        { type: "well", dx: -6, dy: 6 },
        { type: "totem", dx: 0, dy: -6 },
    ],
    town: [
        { type: "cottage", dx: -12, dy: -8 },
        { type: "cottage", dx: 12, dy: -9 },
        { type: "cottage", dx: -14, dy: 9 },
        { type: "cottage", dx: 13, dy: 10 },
        { type: "cottage", dx: 0, dy: 13 },
        { type: "round-hut", dx: -17, dy: 0 },
        { type: "round-hut", dx: 18, dy: 1 },
        { type: "windmill", dx: -7, dy: -12 },
        { type: "smithy", dx: 9, dy: 9 },
        { type: "workshop", dx: -8, dy: 12 },
        { type: "temple", dx: 1, dy: -13 },
        { type: "granary", dx: 7, dy: -8 },
        { type: "crop-plot", dx: -18, dy: 5 },
        { type: "crop-plot", dx: 19, dy: -4 },
        { type: "market-stall", dx: 5, dy: -3 },
        { type: "market-stall", dx: -5, dy: -3 },
        { type: "cook-pot", dx: -2, dy: 2 },
        { type: "well", dx: -6, dy: 6 },
        { type: "totem", dx: 0, dy: -6 },
        { type: "shrine", dx: 8, dy: -13 },
    ],
};

const JOBS: Job[] = [
    "woodcutter",
    "forager",
    "farmer",
    "fisher",
    "builder",
    "stonecutter",
    "woodcutter",
    "forager",
];
const STAGES: Stage[] = ["camp", "village", "village", "town"];

/**
 * A village grown at once for the home screen: the camp the game begins with, or one built out
 * to a village or a town, at some time of year and day, to be looked at from a drifting camera.
 */
export function createPostcard(seed: string, stage: Stage, land: SiteKind): Postcard {
    const world = new World(seed, undefined, { site: land, boons: [] });
    const rng = createRng(hashSeed(`${seed}:postcard`));
    const { settlement, site } = world;

    world.records = false;

    if (stage !== "camp") {
        const hub = { tx: site.tx, ty: site.ty + 4 };
        const tier = stage === "town" ? 2 : 1;

        world.era = stage === "town" ? 3 : 2;

        for (const { type, dx, dy, facing } of GROWTH[stage]) {
            const building = placeNear(settlement, type, site.tx + dx, site.ty + dy, facing);

            if (building && placementOf(type) === "foundation") {
                const route = findPath(hub, doorOf(building), roadCost(settlement));

                if (route) {
                    settlement.pave([hub, ...route], tier);
                }
            }
        }

        for (const store of settlement.finished("storehouse")) {
            store.store = { level: 1, goods: ["grain"] };
        }

        for (let people = stage === "town" ? 14 : 7; people > 0; people--) {
            world.arrive();
        }
    }

    world.villagers.forEach((villager, index) => {
        villager.assign(JOBS[index % JOBS.length]!);

        // Nobody starts at the fire together: each is somewhere about the village already.
        for (let attempt = 0; attempt < 30; attempt++) {
            const spot = { tx: site.tx + rng.int(-14, 14), ty: site.ty + rng.int(-9, 12) };

            if (world.terrain.at(spot.tx, spot.ty).level && !settlement.obstacleAt(spot.tx, spot.ty)) {
                const { x, y } = tileCenter(spot.tx, spot.ty);

                villager.walker.x = x;
                villager.walker.y = y;
                break;
            }
        }
    });
    world.fog.reveal(site.tx, site.ty, 80);

    const season = rng.pick([...SEASONS]);
    // Mostly the working day, so that people are about; now and then the night.
    const night = rng.chance(0.07);

    world.sky.hour = night ? rng.range(22, 24) : rng.range(8, 16.5);

    const weather: WeatherMode =
        season === "winter" && rng.chance(0.6)
            ? "snow"
            : rng.chance(0.18)
              ? "rain"
              : rng.chance(0.12)
                ? "fog"
                : "auto";
    const angle = rng.range(0, Math.PI * 2);
    const away = rng.range(2, 5) * TILE;

    return {
        world,
        stage,
        seed,
        look: {
            season,
            time: "cycle",
            weather,
            shot: {
                x: site.tx * TILE + Math.cos(angle) * away,
                y: site.ty * TILE + Math.sin(angle) * away,
                zoom: rng.pick([2, 2.5, 3]),
                // Mostly sideways, never quite still.
                dx: rng.pick([-1, 1]) * rng.range(0.02, 0.04),
                dy: rng.range(-0.012, 0.012),
            },
        },
    };
}

/** A random postcard: any land, and a stage that is likelier to be grown than bare. */
export function randomPostcard(): Postcard {
    const seed = randomSeed();
    const rng = createRng(hashSeed(seed));

    return createPostcard(seed, rng.pick(STAGES), rng.pick(LANDS).id);
}
