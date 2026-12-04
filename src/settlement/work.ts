import { DAY_SECONDS } from "../atmosphere/sky";
import { rulesFor, type Resource } from "../game/resources";
import type { Job } from "../game/jobs";
import { isTree, type Planting } from "../world/vegetation";
import { isFrozen } from "./fish";
import { walkCost } from "./navigation";
import { searchOutward } from "./search";
import { doorOf, plantKey, type Building, type Site } from "./settlement";
import { tileCenter, type Tile } from "./tiles";
import type { Facing } from "./walker";
import type { Villager } from "./people";
import { DISTRICT } from "../chaos/heat";
import type { World } from "./world";

/** One piece of work: go somewhere, spend some time there, and have something come of it. */
export interface Plan {
    /** What the villager is doing, for the player. */
    label: string;
    tile: Tile;
    seconds: number;
    facing: Facing;
    /** Whether the villager visibly works while there. */
    busy: boolean;
    finish: () => void;
    /** Releases whatever was reserved, if the plan is dropped. */
    cancel?: () => void;
}

/** Either something to do, or why there is nothing. */
export type Decision = Plan | string;

/** How far from the storehouse gatherers will roam, in tiles. */
const REACH = 34;

/** What one trip brings in. */
export const YIELD = { wood: 3, stone: 2, berries: 2, fish: 2, grain: 4, flux: 1 };

const REGROWTH = { tree: 4 * DAY_SECONDS, rock: 9 * DAY_SECONDS, bush: DAY_SECONDS };
const GAME_RETURNS = 3 * DAY_SECONDS;

const MEAT: Record<string, number> = { hare: 3, deer: 8, boar: 10, mammoth: 22 };

function canStand(world: World, tile: Tile): boolean {
    return walkCost(world.settlement, "small")(tile.tx, tile.ty) !== Infinity;
}

/** A free tile beside a building, its doorstep for choice. */
export function standBy(world: World, building: Building): Tile {
    const door = doorOf(building);

    if (canStand(world, door)) {
        return door;
    }

    for (let ty = building.ty - 1; ty <= building.ty + building.height; ty++) {
        for (let tx = building.tx - 1; tx <= building.tx + building.width; tx++) {
            if (canStand(world, { tx, ty })) {
                return { tx, ty };
            }
        }
    }

    return door;
}

function nearest(buildings: Building[], from: Tile): Building | undefined {
    const distance = (building: Building) => Math.hypot(building.tx - from.tx, building.ty - from.ty);

    return [...buildings].sort((a, b) => distance(a) - distance(b))[0];
}

/** Where goods are dropped off: the closest storehouse, else the campfire. */
export function depot(world: World, from: Tile): Building | undefined {
    return (
        nearest(world.settlement.finished("storehouse"), from) ??
        nearest(world.settlement.finished("campfire"), from)
    );
}

function depotTile(world: World, from: Tile): Tile {
    const store = depot(world, from);

    return store ? standBy(world, store) : world.site;
}

function simple(
    label: string,
    tile: Tile,
    seconds: number,
    finish: () => void,
    facing: Facing = "side",
): Plan {
    return { label, tile, seconds, finish, facing, busy: true };
}

/** Finds the nearest plant of a sort that nobody else is after. */
function findPlant(world: World, home: Tile, sort: string, wanted: (plant: Planting) => boolean) {
    return world.searchFor(sort, () =>
        searchOutward(home, Math.min(REACH, world.surveyed), (tile) => {
            const plant = world.terrain
                .at(tile.tx, tile.ty)
                .plants.find(
                    (entry) =>
                        wanted(entry) &&
                        !world.settlement.isRemoved(entry) &&
                        !world.isClaimed(plantKey(entry)),
                );

            return plant && canStand(world, tile) ? { plant, tile } : null;
        }),
    );
}

/** A plan that holds on to a target so that two people do not set out for the same one. */
function claiming(world: World, key: string, plan: Plan): Plan {
    world.claim(key);

    return {
        ...plan,
        finish: () => {
            world.release(key);
            plan.finish();
        },
        cancel: () => {
            world.release(key);
            // A target that could not be reached is left alone for a while.
            world.shun(key);
        },
    };
}

function cutWood(world: World, villager: Villager, home: Tile): Decision {
    const found = findPlant(world, home, "tree", (plant) => isTree(plant.kind));

    if (!found) {
        return "No trees within reach";
    }

    return claiming(
        world,
        plantKey(found.plant),
        simple("Felling a tree", found.tile, 12, () => {
            world.settlement.fell(found.plant, world.elapsed + REGROWTH.tree);
            villager.load = { resource: "wood", amount: YIELD.wood };
        }),
    );
}

function cutStone(world: World, villager: Villager, home: Tile): Decision {
    const take = () => {
        villager.load = { resource: "stone", amount: YIELD.stone };
    };

    const boulder = findPlant(world, home, "boulder", (plant) => plant.kind === "rock");

    if (boulder) {
        return claiming(
            world,
            plantKey(boulder.plant),
            simple("Breaking a boulder", boulder.tile, 12, () => {
                world.settlement.fell(boulder.plant, world.elapsed + REGROWTH.rock);
                take();
            }),
        );
    }

    const face = world.searchFor("face", () =>
        searchOutward(home, Math.min(REACH, world.surveyed), (tile) =>
            world.terrain.at(tile.tx + 1, tile.ty).steep && canStand(world, tile) ? tile : null,
        ),
    );

    return face ? simple("Quarrying a rock face", face, 14, take) : "No stone within reach";
}

function forage(world: World, villager: Villager, home: Tile): Decision {
    if (world.season === "winter") {
        return "Nothing to pick in winter";
    }

    const found = findPlant(
        world,
        home,
        "bush",
        (plant) => plant.kind === "bush" && !world.isClaimed(`pick:${plantKey(plant)}`),
    );

    if (!found) {
        return "No ripe bushes within reach";
    }

    return claiming(
        world,
        plantKey(found.plant),
        simple("Picking berries", found.tile, 10, () => {
            // A picked bush stands, but bears nothing for a day.
            world.claim(`pick:${plantKey(found.plant)}`, REGROWTH.bush);
            villager.load = { resource: "berries", amount: YIELD.berries };
        }),
    );
}

function fish(world: World, villager: Villager, home: Tile): Decision {
    const shore = world.shoreNear(home);
    const open = shore.filter((tile) => {
        const water = tileCenter(tile.tx, tile.ty + 1);

        return !isFrozen(world.terrain, water.x, water.y, world.season);
    });

    if (!open.length) {
        return shore.length ? "The water is frozen" : "No shore within reach";
    }

    // Fish bite better in rain and at the ends of the day.
    const lucky = world.conditions.twilight || world.sky.now.rain > 0.3;

    return simple(
        "Fishing",
        world.rng.pick(open.slice(0, 12)),
        9,
        () => {
            villager.load = { resource: "fish", amount: YIELD.fish + (lucky ? 1 : 0) };
        },
        "down",
    );
}

function hunt(world: World, villager: Villager, home: Tile): Decision {
    const prey = world.creatures
        .filter((creature) => creature.isGame && !world.isClaimed(`prey:${creature.id}`))
        .map((creature) => {
            const tile = creature.walker.tile;

            return { creature, tile, distance: Math.hypot(tile.tx - home.tx, tile.ty - home.ty) };
        })
        .filter(({ distance }) => distance < REACH)
        .sort((a, b) => a.distance - b.distance)[0];

    if (!prey) {
        return "No game within reach";
    }

    const { creature, tile } = prey;

    // The quarry freezes while it is being stalked.
    creature.stalked = 40;

    return claiming(
        world,
        `prey:${creature.id}`,
        simple(`Stalking a ${creature.species}`, tile, 4, () => {
            const now = creature.walker.tile;

            if (Math.hypot(now.tx - villager.walker.tile.tx, now.ty - villager.walker.tile.ty) > 3) {
                return;
            }

            creature.kill(world.elapsed + GAME_RETURNS);
            villager.load = { resource: "meat", amount: MEAT[creature.species] ?? 3 };
        }),
    );
}

function farm(world: World, villager: Villager): Decision {
    const plots = world.settlement.finished("crop-plot");

    if (!plots.length) {
        return "There are no wheat plots";
    }

    const ripe = nearest(
        plots.filter((plot) => plot.crop!.loads > 0),
        villager.walker.tile,
    );

    if (ripe) {
        return simple(
            "Harvesting wheat",
            standBy(world, ripe),
            5,
            () => {
                if (ripe.crop!.loads > 0) {
                    ripe.crop!.loads--;
                    villager.load = { resource: "grain", amount: YIELD.grain };
                }
            },
            "up",
        );
    }

    if (world.season === "winter") {
        return "The fields lie fallow";
    }

    const plot = world.rng.pick(plots);

    return simple(
        "Tending the wheat",
        standBy(world, plot),
        7,
        () => {
            if (!plot.crop!.loads) {
                plot.crop!.growth = Math.min(1, plot.crop!.growth + 0.04);
            }
        },
        "up",
    );
}

const MATERIALS = ["wood", "stone"] as const;

function missing(site: Site, material: (typeof MATERIALS)[number]): number {
    return site.need[material] - site.delivered[material] - site.coming[material];
}

function build(world: World, villager: Villager): Decision {
    const sites = [...world.settlement.buildings.values()].filter((building) => building.site);
    let waiting = "Nothing to build";

    for (const building of sites) {
        const site = building.site!;

        for (const material of MATERIALS) {
            if (missing(site, material) <= 0) {
                continue;
            }

            if (world.stock[material] < 1) {
                waiting = `Waiting for ${material}`;
                continue;
            }

            return {
                label: `Fetching ${material}`,
                tile: depotTile(world, villager.walker.tile),
                seconds: 0.8,
                facing: "up",
                busy: false,
                finish: () => {
                    const amount = Math.min(5, missing(site, material), Math.floor(world.stock[material]));

                    if (amount > 0 && world.settlement.buildings.has(building.id)) {
                        world.stock[material] -= amount;
                        site.coming[material] += amount;
                        villager.load = { resource: material, amount, site: building.id };
                    }
                },
            };
        }

        if (MATERIALS.every((material) => site.delivered[material] >= site.need[material])) {
            return simple("Building", standBy(world, building), 4, () => world.workOn(building, 4), "up");
        }
    }

    return waiting;
}

/** Takes what a villager is carrying where it belongs: to a building site or to store. */
export function deliver(world: World, villager: Villager): Plan {
    const load = villager.load!;
    const target = load.site === undefined ? undefined : world.settlement.buildings.get(load.site);

    if (target?.site) {
        const material = load.resource as (typeof MATERIALS)[number];

        return {
            label: `Carrying ${load.resource} to the building site`,
            tile: standBy(world, target),
            seconds: 0.8,
            facing: "up",
            busy: false,
            finish: () => {
                if (target.site) {
                    target.site.coming[material] -= load.amount;
                    target.site.delivered[material] += load.amount;
                    villager.load = null;
                }
            },
        };
    }

    // The site is gone, so the goods go back into store.
    load.site = undefined;

    return {
        label: `Carrying ${load.resource} to store`,
        tile: depotTile(world, villager.walker.tile),
        seconds: 0.8,
        facing: "up",
        busy: false,
        finish: () => {
            world.stock[load.resource] += load.amount;
            villager.load = null;
        },
    };
}

function attend(world: World, type: string, label: string, finish: () => void, none: string): Decision {
    const places = world.settlement.finished(type);

    return places.length ? simple(label, standBy(world, world.rng.pick(places)), 12, finish, "up") : none;
}

export function decide(world: World, villager: Villager, job: Job): Decision {
    const home = depotTile(world, world.site);

    switch (job) {
        case "woodcutter":
            return cutWood(world, villager, home);
        case "stonecutter":
            return cutStone(world, villager, home);
        case "forager":
            return forage(world, villager, home);
        case "farmer":
            return farm(world, villager);
        case "fisher":
            return fish(world, villager, home);
        case "hunter":
            return hunt(world, villager, home);
        case "builder":
            return build(world, villager);
        case "warden":
            return patrol(world);
        case "priest":
            return attend(
                world,
                "temple",
                "Studying at the temple",
                () => {
                    world.stock.knowledge += world.chaos.band.study;
                },
                "There is no temple",
            );
        case "flux-weaver":
            return attend(
                world,
                "flux-altar",
                "Drawing Flux",
                () => {
                    // Wilder times give up more Flux, and drawing it off takes some of the edge away.
                    const amount = YIELD.flux + Math.floor(world.chaos.level / 35);

                    villager.load = { resource: "flux" as Resource, amount };
                    world.chaos.stir(-1);
                },
                "There is no Flux altar",
            );
        case "idle":
            return "Waiting for work";
    }
}

export function nearestFire(world: World, from: Tile): Building | null {
    return (
        nearest(
            world.chaos.burning.filter((building) => building.fire),
            from,
        ) ?? null
    );
}

/** Wardens walk the most heated district, cooling it as they go. */
function patrol(world: World): Decision {
    const hot = world.chaos.heat.hottest;
    const middle = hot
        ? { tx: hot.column * DISTRICT + DISTRICT / 2, ty: hot.row * DISTRICT + DISTRICT / 2 }
        : world.site;
    const target = { tx: middle.tx + world.rng.int(-3, 3), ty: middle.ty + world.rng.int(-3, 3) };

    if (!canStand(world, target)) {
        return "Looking for a way through";
    }

    return simple("Keeping order", target, 6, () => world.chaos.scar(target.tx, target.ty, -0.12), "down");
}

/** Buildings people can sleep in. */
export function homes(world: World): Building[] {
    return [...world.settlement.buildings.values()].filter(
        (building) => !building.site && rulesFor(building.type).beds,
    );
}
