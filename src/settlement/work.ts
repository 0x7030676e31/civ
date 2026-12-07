import { BREEDS, type Growth, type GrowthKind } from "../game/greatBeasts";
import { DAY_SECONDS } from "../atmosphere/sky";
import { rulesFor, surfaceOf, type Resource } from "../game/resources";
import type { Job } from "../game/jobs";
import { isTree, type Planting } from "../world/vegetation";
import { isFrozen } from "./fish";
import { findPath, walkCost } from "./navigation";
import { searchOutward } from "./search";
import { doorOf, isOpen, plantKey, tileFrom, type Building, type Order, type Site } from "./settlement";
import { tileCenter, tileOf, type Tile, type TileArea } from "./tiles";
import type { Facing } from "./walker";
import type { Villager } from "./people";
import { DISTRICT } from "../chaos/heat";
import { MEND } from "../balance/finale";
import type { World } from "./world";
import { strengthAt } from "./districts";
import type { Creature } from "./wildlife";
import { CROPS, GRAINS } from "../game/crops";
import { Beasts } from "./beasts";
import { inGrace } from "../game/calendar";

/** One piece of work: go somewhere, spend some time there, and have something come of it. */
export interface Plan {
    /** What the villager is doing, for the player. */
    label: string;
    tile: Tile;
    seconds: number;
    facing: Facing;
    /** A spot in the world to turn towards while there. It overrides `facing`. */
    look?: { x: number; y: number };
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
export const YIELD = { wood: 3, stone: 3, berries: 3, fish: 2, grain: 4, flux: 1 };
/** How much farther each signpost lets gatherers roam, in tiles. */
const SIGNPOST_REACH = 6;
/** How far a builder or gatherer will go for work that was ordered. */
const ORDER_REACH = 70;
/** How much road material a builder carries at once. */
const ARMFUL = 8;

const REGROWTH = { tree: 4 * DAY_SECONDS, rock: 9 * DAY_SECONDS, bush: DAY_SECONDS };
const GAME_RETURNS = 7 * DAY_SECONDS;
/** Seconds it takes to draw off one lot of Flux. */
const DRAWING = 26;

function canStand(world: World, tile: Tile): boolean {
    return walkCost(world.settlement, "small")(tile.tx, tile.ty) !== Infinity;
}

/** The tiles that run along the four sides of an area. */
function besides({ tx, ty, width, height }: TileArea): Tile[] {
    return [
        ...Array.from({ length: width }, (_, i) => [
            { tx: tx + i, ty: ty + height },
            { tx: tx + i, ty: ty - 1 },
        ]),
        ...Array.from({ length: height }, (_, i) => [
            { tx: tx - 1, ty: ty + i },
            { tx: tx + width, ty: ty + i },
        ]),
    ].flat();
}

/**
 * A free tile beside a building. Something open all round is walked up to by
 * whichever side is nearest to where one comes from; anything else by its doorstep.
 */
export function standBy(world: World, building: Building, from?: Tile): Tile {
    const door = doorOf(building);

    if (from && isOpen(building.type)) {
        const away = (tile: Tile) => Math.hypot(tile.tx - from.tx, tile.ty - from.ty);
        const side = besides(building)
            .sort((a, b) => away(a) - away(b))
            .find((tile) => canStand(world, tile));

        if (side) {
            return side;
        }
    }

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

/** Whether goods of a sort are kept in a building. */
function keeps(building: Building, resource: Resource): boolean {
    return resource === "wood" && building.type === "woodpile"
        ? true
        : !!building.store?.goods.includes(resource);
}

/**
 * Where goods are dropped off and fetched from: the closest place that keeps that
 * sort, else the campfire, where they are heaped outside.
 */
export function depot(world: World, from: Tile, resource?: Resource): Building | undefined {
    const stores = [...world.settlement.finished("storehouse"), ...world.settlement.finished("woodpile")];
    // One that somebody could not get to is passed over for a while.
    const open = (building: Building) => !world.isClaimed(`depot:${building.id}`);
    const fitting = stores.filter(
        (building) =>
            open(building) && (resource ? keeps(building, resource) : building.type === "storehouse"),
    );

    return nearest(fitting, from) ?? nearest(world.settlement.finished("campfire").filter(open), from);
}

function depotTile(world: World, from: Tile, resource?: Resource): Tile {
    const store = depot(world, from, resource);

    return store ? standBy(world, store, from) : world.site;
}

/** The middle of an area of tiles, in world pixels. */
export function middleOf(area: TileArea): [number, number] {
    const corner = tileCenter(area.tx, area.ty);

    return [corner.x + (area.width - 1) * 8, corner.y + (area.height - 1) * 8];
}

const toward = (area: TileArea) => {
    const [x, y] = middleOf(area);

    return { x, y };
};

/** A tile to stand on while working at another, from the sides for choice. */
function standNear(world: World, tile: Tile, sidesFirst: boolean): Tile | null {
    const around = [
        [-1, 0],
        [1, 0],
        [0, 1],
        [0, -1],
    ].map(([dx, dy]) => ({ tx: tile.tx + dx!, ty: tile.ty + dy! }));
    const options = sidesFirst ? [...around, tile] : [tile, ...around];

    return options.find((option) => canStand(world, option)) ?? null;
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

/** Finds the nearest plant of a sort that nobody else is after, and where to stand by it. */
function findPlant(world: World, home: Tile, sort: string, wanted: (plant: Planting) => boolean) {
    const reach = REACH + SIGNPOST_REACH * strengthAt(world, "signpost", home, 2);

    return world.searchFor(sort, () =>
        searchOutward(home, Math.min(reach, world.surveyed), (tile) => {
            const plant = world.terrain
                .at(tile.tx, tile.ty)
                .plants.find(
                    (entry) =>
                        wanted(entry) &&
                        !world.settlement.isRemoved(entry) &&
                        !world.isClaimed(plantKey(entry)),
                );

            const beside = plant && standNear(world, tile, true);

            return plant && beside ? { plant, tile: beside } : null;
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

/**
 * A tile to stand on to fell something crowded about by other trees, when none of the tiles beside it can be
 * stood on or got to: the nearest that can, a little farther off.
 */
function standFarther(world: World, tile: Tile, from: Tile): Tile | null {
    const ring: Tile[] = [];

    for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
            const reach = Math.max(Math.abs(dx), Math.abs(dy));

            if (reach >= 2 && canStand(world, { tx: tile.tx + dx, ty: tile.ty + dy })) {
                ring.push({ tx: tile.tx + dx, ty: tile.ty + dy });
            }
        }
    }

    ring.sort(
        (a, b) => Math.hypot(a.tx - tile.tx, a.ty - tile.ty) - Math.hypot(b.tx - tile.tx, b.ty - tile.ty),
    );

    return ring.slice(0, 8).find((option) => canReach(world, from, option)) ?? null;
}

/** Whether somebody could walk from where they are to a place. */
function canReach(world: World, from: Tile, to: Tile): boolean {
    return !!findPath(from, to, walkCost(world.settlement, "small"));
}

/**
 * The nearest tree or boulder somebody has asked to have taken down that can be got to, and, if some
 * that were asked for are walled in by other trees, the nearest of those.
 */
function nearestOrder(world: World, villager: Villager, tree: boolean) {
    const here = villager.walker;
    const candidates: { order: Order; stand: Tile; distance: number }[] = [];
    let shut: { order: Order; distance: number } | null = null;

    for (const [key, order] of world.settlement.orders) {
        if (order.tree !== tree || world.isClaimed(key)) {
            continue;
        }

        const distance = Math.hypot(order.x - here.x, order.y - here.y);

        if (distance >= ORDER_REACH * 16) {
            continue;
        }

        const near = standNear(world, tileOf(order.x, order.y), true);
        // Right beside it is best; where that cannot be got to, a little farther off will do.
        const stand =
            near && canReach(world, here.tile, near)
                ? near
                : standFarther(world, tileOf(order.x, order.y), here.tile);

        if (stand) {
            candidates.push({ order, stand, distance });
        } else if (!shut || distance < shut.distance) {
            // Nowhere at all to stand by it: other trees crowd all round.
            shut = { order, distance };
        }
    }

    candidates.sort((a, b) => a.distance - b.distance);

    let walled: { order: Order; distance: number } | null = shut;

    // Only the nearest few are tried: asking the way to a walled-in tree is not cheap.
    for (const candidate of candidates.slice(0, 5)) {
        if (canReach(world, here.tile, candidate.stand)) {
            return { best: candidate, walled: null };
        }

        if (!walled || candidate.distance < walled.distance) {
            walled = candidate;
        }
    }

    return { best: null, walled };
}

/**
 * A tree to fell to open the way to one that is walled in: the one nearest to it that can be got to.
 * Cutting through a thick wood one tree after another is how a path is made.
 */
function wayThrough(world: World, villager: Villager, goal: { x: number; y: number }) {
    const centre = tileOf(goal.x, goal.y);
    let best: { plant: Planting; stand: Tile; distance: number } | null = null;

    for (let dy = -7; dy <= 7; dy++) {
        for (let dx = -7; dx <= 7; dx++) {
            const tile = { tx: centre.tx + dx, ty: centre.ty + dy };

            for (const plant of world.terrain.at(tile.tx, tile.ty).plants) {
                if (
                    !isTree(plant.kind) ||
                    world.settlement.isRemoved(plant) ||
                    world.isClaimed(plantKey(plant))
                ) {
                    continue;
                }

                const distance = Math.hypot(plant.x - goal.x, plant.y - goal.y);
                const stand: Tile | null =
                    !best || distance < best.distance ? standNear(world, tile, true) : null;

                if (stand && canReach(world, villager.walker.tile, stand)) {
                    best = { plant, stand, distance };
                }
            }
        }
    }

    return best;
}

/** How much a trip for wood or stone brings in, with the tools there are. */
function haul(world: World, resource: "wood" | "stone", at: Tile): number {
    const skill = world.has(resource === "wood" ? "axes" : "masonry") ? 1 : 0;

    // Tools come from a smithy near enough to fetch them from.
    return YIELD[resource] + skill + strengthAt(world, "smithy", at, 1);
}

function takeDown(
    world: World,
    villager: Villager,
    label: string,
    plant: { x: number; y: number },
    stand: Tile,
    resource: "wood" | "stone",
): Plan {
    const key = plantKey(plant);
    const regrows = resource === "wood" ? REGROWTH.tree : REGROWTH.rock;

    return claiming(world, key, {
        ...simple(label, stand, 12, () => {
            world.settlement.fell(plant, world.elapsed + regrows);
            villager.load = { resource, amount: haul(world, resource, villager.walker.tile) };
        }),
        look: { x: plant.x, y: plant.y - 4 },
    });
}

function cutWood(world: World, villager: Villager, home: Tile): Decision {
    const { best: ordered, walled } = nearestOrder(world, villager, true);

    if (ordered) {
        return takeDown(world, villager, "Clearing the way", ordered.order, ordered.stand, "wood");
    }

    // What is wanted down is walled in by the wood: cut towards it.
    const through = walled && wayThrough(world, villager, walled.order);

    if (through) {
        return takeDown(world, villager, "Cutting a way through", through.plant, through.stand, "wood");
    }

    const sprung =
        glean(world, villager, home, ["pine"], (growth) => !!growth.ordered) ??
        glean(world, villager, home, ["pine"]);

    if (sprung) {
        return sprung;
    }

    const found = findPlant(world, home, "tree", (plant) => isTree(plant.kind));

    if (!found) {
        return "No trees within reach";
    }

    return takeDown(world, villager, "Felling a tree", found.plant, found.tile, "wood");
}

function cutStone(world: World, villager: Villager, home: Tile): Decision {
    const { best: ordered } = nearestOrder(world, villager, false);

    if (ordered) {
        return takeDown(world, villager, "Clearing a boulder", ordered.order, ordered.stand, "stone");
    }

    const boulder = findPlant(world, home, "boulder", (plant) => plant.kind === "rock");

    if (boulder) {
        return takeDown(world, villager, "Breaking a boulder", boulder.plant, boulder.tile, "stone");
    }

    const face = world.searchFor("face", () =>
        searchOutward(home, Math.min(REACH, world.surveyed), (tile) =>
            world.terrain.at(tile.tx + 1, tile.ty).steep && canStand(world, tile) ? tile : null,
        ),
    );

    if (!face) {
        return "No stone within reach";
    }

    return {
        ...simple("Quarrying a rock face", face, 14, () => {
            villager.load = { resource: "stone", amount: haul(world, "stone", villager.walker.tile) };
        }),
        look: toward({ tx: face.tx + 1, ty: face.ty, width: 1, height: 1 }),
    };
}

/** Gathering what a great beast has left behind it. */
function glean(
    world: World,
    villager: Villager,
    home: Tile,
    kinds: GrowthKind[],
    wanted: (growth: Growth) => boolean = () => true,
): Plan | null {
    const found = world.beasts.growths
        .filter((growth) => kinds.includes(growth.kind) && wanted(growth))
        .filter((growth) => world.fog.knows(growth.tx, growth.ty))
        .map((growth) => ({ growth, distance: Math.hypot(growth.tx - home.tx, growth.ty - home.ty) }))
        .filter(
            ({ growth, distance }) => distance < REACH && !world.isClaimed(`glean:${growth.tx},${growth.ty}`),
        )
        .sort((a, b) => a.distance - b.distance)[0];

    if (!found) {
        return null;
    }

    const { growth } = found;
    const tile = standNear(world, growth, true);

    if (!tile) {
        return null;
    }

    const wood = growth.kind === "pine";
    const label = {
        moss: "Picking where the Mossback walked",
        pine: "Felling a sprung pine",
        fruit: "Gathering lantern fruit",
    }[growth.kind];

    return claiming(world, `glean:${growth.tx},${growth.ty}`, {
        ...simple(label, tile, wood ? 10 : 8, () => {
            world.beasts.gather(world, growth);
            villager.load = wood
                ? { resource: "wood", amount: haul(world, "wood", villager.walker.tile) }
                : { resource: "berries", amount: YIELD.berries + (world.has("baskets") ? 1 : 0) };
        }),
        look: tileCenter(growth.tx, growth.ty),
    });
}

/** Picking in a bloom that has been anchored, which bears the year round. */
function reap(world: World, villager: Villager, home: Tile): Plan | null {
    const bloom = world.chaos.outbreaks.anchored.find(
        (rift) => rift.kind === "bloom" && Math.hypot(rift.tx - home.tx, rift.ty - home.ty) < REACH * 1.5,
    );
    const around = bloom && {
        tx: bloom.tx + world.rng.int(-2, 2),
        ty: bloom.ty + world.rng.int(-2, 2),
    };
    const tile = around && standNear(world, around, false);

    if (!bloom || !tile) {
        return null;
    }

    return {
        ...simple("Gathering in the bloom", tile, 9, () => {
            villager.load = { resource: "berries", amount: YIELD.berries + (world.has("baskets") ? 1 : 0) };
        }),
        look: tileCenter(bloom.tx, bloom.ty),
    };
}

function forage(world: World, villager: Villager, home: Tile): Decision {
    const windfall = glean(world, villager, home, ["fruit", "moss"]) ?? reap(world, villager, home);

    if (windfall) {
        return windfall;
    }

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

    return claiming(world, plantKey(found.plant), {
        ...simple("Picking berries", found.tile, 10, () => {
            // A picked bush stands, but bears nothing for a day.
            world.claim(`pick:${plantKey(found.plant)}`, REGROWTH.bush);
            villager.load = { resource: "berries", amount: YIELD.berries + (world.has("baskets") ? 1 : 0) };
        }),
        look: { x: found.plant.x, y: found.plant.y - 4 },
    });
}

function fish(world: World, villager: Villager, home: Tile): Decision {
    const shore = world.shoreNear(home);
    const open = shore.filter(({ water }) => {
        const middle = tileCenter(water.tx, water.ty);

        return !isFrozen(world.terrain, middle.x, middle.y, world.season);
    });

    if (!open.length) {
        return shore.length ? "The water is frozen" : "No shore within reach";
    }

    // Fish bite better in rain and at the ends of the day.
    const lucky = world.conditions.twilight || world.sky.now.rain > 0.3;
    const spot = world.rng.pick(open.slice(0, 12));

    // Nobody fishes where a shark is cruising.
    if (world.sharkNear(spot.water)) {
        return "Waiting out a shark";
    }

    return {
        ...simple("Fishing", spot.land, 9, () => {
            const extra = (lucky ? 1 : 0) + (world.has("baskets") ? 1 : 0);

            villager.load = { resource: "fish", amount: YIELD.fish + extra };
        }),
        look: tileCenter(spot.water.tx, spot.water.ty),
    };
}

/** The marked beast nearest the camp that nobody is after yet, within a distance in tiles. */
function nearestBeast(world: World, reach: number) {
    return world.wildlife.beasts
        .filter((beast) => !beast.spared && !world.isClaimed(`prey:${beast.id}`))
        .map((beast) => {
            const tile = beast.walker.tile;

            return { beast, tile, distance: Math.hypot(tile.tx - world.site.tx, tile.ty - world.site.ty) };
        })
        .filter(({ distance }) => distance < reach)
        .sort((a, b) => a.distance - b.distance)[0];
}

/** Goes after a marked beast and takes the Flux out of it. */
function confront(
    world: World,
    villager: Villager,
    { beast, tile }: NonNullable<ReturnType<typeof nearestBeast>>,
    label: string,
    risk: number,
): Plan {
    beast.stalked = 45;

    return claiming(world, `prey:${beast.id}`, {
        ...simple(label, standNear(world, tile, true) ?? tile, 7, () => {
            const now = beast.walker.tile;

            const gone = Math.hypot(now.tx - villager.walker.tile.tx, now.ty - villager.walker.tile.ty) > 3;

            if (gone || beast.spared) {
                return;
            }

            world.wildlife.slay(beast, world.elapsed);
            villager.load = { resource: "flux", amount: Beasts.yieldOf(beast) };

            const breed = beast.breed && BREEDS[beast.breed];

            if (breed) {
                world.log(`The ${breed.name.toLowerCase()} has been brought down.`, "good");
            }

            // Whatever steadiness it lent goes with it.
            if (beast.breed === "oldoak") {
                world.chaos.stir(15);
            }

            if (!inGrace(world.elapsed) && world.rng.chance(breed ? breed.risk : risk)) {
                world.injure(villager, `was hurt bringing down the marked ${beast.species}`);
            }
        }),
        look: { x: beast.walker.x, y: beast.walker.y },
    });
}

/** How much meat one trip from a body brings in. */
const CARRY = 4;

/** Takes as much meat off a body as can be carried. */
function cut(world: World, villager: Villager, creature: Creature) {
    const amount = Math.min(CARRY, creature.carcass?.meat ?? 0);

    if (amount > 0) {
        creature.carcass!.meat -= amount;
        villager.load = { resource: "meat", amount };

        if (creature.carcass!.meat <= 0) {
            world.wildlife.bury(creature, world.elapsed + GAME_RETURNS);
        }
    }
}

/** The nearest animal around the camp that passes a test and that nobody else is after. */
function nearestAnimal(world: World, home: Tile, wanted: (creature: Creature) => boolean) {
    return world.creatures
        .filter((creature) => wanted(creature) && !world.isClaimed(`prey:${creature.id}`))
        .map((creature) => {
            const tile = creature.walker.tile;

            return { creature, tile, distance: Math.hypot(tile.tx - home.tx, tile.ty - home.ty) };
        })
        .filter(({ distance }) => distance < REACH)
        .sort((a, b) => a.distance - b.distance)[0];
}

function hunt(world: World, villager: Villager, home: Tile): Decision {
    const beast = nearestBeast(world, 45);

    if (beast) {
        const { breed, species } = beast.beast;
        const quarry = breed ? `the ${BREEDS[breed].name.toLowerCase()}` : `a ${species} that is not right`;

        return confront(world, villager, beast, `Hunting ${quarry}`, 0.18);
    }

    // Meat already lying about is fetched before anything else is killed.
    const body = nearestAnimal(world, home, (creature) => !!creature.carcass?.meat);
    const prey = body ?? nearestAnimal(world, home, (creature) => creature.isGame && !creature.marked);

    if (!prey) {
        return "No game within reach";
    }

    const { creature, tile } = prey;
    const stand = standNear(world, tile, true) ?? tile;

    if (!body) {
        // The quarry freezes while it is being stalked.
        creature.stalked = 40;
    }

    return claiming(world, `prey:${creature.id}`, {
        ...simple(
            body ? `Cutting meat from a ${creature.species}` : `Stalking a ${creature.species}`,
            stand,
            body ? 5 : 10,
            () => {
                const now = creature.walker.tile;

                if (Math.hypot(now.tx - villager.walker.tile.tx, now.ty - villager.walker.tile.ty) > 3) {
                    return;
                }

                if (!body) {
                    world.wildlife.kill(creature, world.elapsed);
                }

                cut(world, villager, creature);
            },
        ),
        look: { x: creature.walker.x, y: creature.walker.y },
    });
}

function farm(world: World, villager: Villager): Decision {
    const plots = world.settlement.finished("crop-plot");

    if (!plots.length) {
        return "There are no fields";
    }

    const ripe = nearest(
        plots.filter((plot) => plot.crop!.loads > 0),
        villager.walker.tile,
    );
    const cropOf = (plot: Building) => CROPS[plot.crop!.kind ?? "wheat"];

    if (ripe) {
        // In a shared field the two crops come in by turns.
        const second = ripe.crop!.second;
        const crop = second && ripe.crop!.loads % 2 === 0 ? CROPS[second] : cropOf(ripe);

        return {
            ...simple(
                `Harvesting ${crop.name.toLowerCase()}`,
                standBy(world, ripe, villager.walker.tile),
                5,
                () => {
                    if (ripe.crop!.loads > 0) {
                        const milled = GRAINS.includes(crop.resource)
                            ? 2 * strengthAt(world, "windmill", { tx: ripe.tx, ty: ripe.ty }, 1)
                            : 0;
                        const amount =
                            Math.max(1, Math.round(crop.load * world.fieldFit(ripe, crop.id))) + milled;

                        ripe.crop!.loads--;
                        villager.load = { resource: crop.resource, amount };
                    }
                },
            ),
            look: toward(ripe),
        };
    }

    const tended = plots.filter((plot) => world.season !== "winter" || cropOf(plot).hardiness > 0);

    if (!tended.length) {
        return "The fields lie fallow";
    }

    const plot = world.rng.pick(tended);

    return {
        ...simple(
            `Tending the ${cropOf(plot).name.toLowerCase()}`,
            standBy(world, plot, villager.walker.tile),
            7,
            () => {
                if (!plot.crop!.loads) {
                    plot.crop!.growth = Math.min(1, plot.crop!.growth + 0.04);
                }
            },
        ),
        look: toward(plot),
    };
}

const MATERIALS = ["wood", "stone"] as const;

function missing(site: Site, material: (typeof MATERIALS)[number]): number {
    return site.need[material] - site.delivered[material] - site.coming[material];
}

/** Taking something down is half the work of putting it up. */
export function razeWork(type: string): number {
    return rulesFor(type).work * 0.5;
}

/** Roads and floors cost nothing to take up. */
const REMOVAL = { name: "road", work: 1.4, cost: { wood: 0, stone: 0 } };

/** Planned tiles ready to be worked on that nobody has taken on, nearest first. */
function readyPlans(world: World, villager: Villager) {
    const here = villager.walker;

    const distance = (key: number) => {
        const { tx, ty } = tileFrom(key);
        const middle = tileCenter(tx, ty);

        return Math.hypot(middle.x - here.x, middle.y - here.y);
    };

    return [...world.settlement.plans]
        .filter(([key]) => !world.isClaimed(`plan:${key}`) && world.settlement.isReady(key))
        .map(([key, { kind, tier }]) => ({
            key,
            removal: kind === "remove",
            surface: kind === "remove" ? REMOVAL : surfaceOf(kind, tier),
            at: distance(key),
        }))
        .sort((a, b) => a.at - b.at);
}

const materialOf = (cost: { wood: number; stone: number }) =>
    cost.wood ? ("wood" as const) : cost.stone ? ("stone" as const) : null;

/** Lays one planned tile, using up what it costs of the load in hand. */
function layTile(
    world: World,
    villager: Villager,
    ready: ReturnType<typeof readyPlans>[number],
): Plan | null {
    const tile = tileFrom(ready.key);
    const stand = standNear(world, tile, false);

    if (!stand) {
        return null;
    }

    const material = materialOf(ready.surface.cost);

    return claiming(world, `plan:${ready.key}`, {
        label: ready.removal ? "Taking up paving" : `Laying ${ready.surface.name.toLowerCase()}`,
        tile: stand,
        seconds: ready.surface.work,
        facing: "down",
        look: stand === tile ? undefined : tileCenter(tile.tx, tile.ty),
        busy: true,
        finish: () => {
            const laid = world.settlement.complete(ready.key);
            const load = villager.load;

            if (laid && material && load) {
                load.amount -= ready.surface.cost[material];

                if (load.amount <= 0) {
                    villager.load = null;
                }
            }
        },
    });
}

/** Work on roads and foundations: laying what is free, or fetching material for the rest. */
function pave(world: World, villager: Villager): Decision {
    const ready = readyPlans(world, villager);
    let waiting = world.settlement.plans.size ? "Waiting for the way to be cleared" : "Nothing to build";

    for (const entry of ready) {
        const material = materialOf(entry.surface.cost);

        if (!material) {
            const plan = layTile(world, villager, entry);

            if (plan) {
                return plan;
            }
        } else if (world.stock[material] >= entry.surface.cost[material]) {
            const needed = ready
                .filter((other) => materialOf(other.surface.cost) === material)
                .reduce((sum, other) => sum + other.surface.cost[material], 0);

            return {
                label: `Fetching ${material}`,
                tile: depotTile(world, villager.walker.tile, material),
                seconds: 0.8,
                facing: "up",
                busy: false,
                finish: () => {
                    const amount = Math.min(ARMFUL, needed, Math.floor(world.stock[material]));

                    if (amount > 0) {
                        world.stock[material] -= amount;
                        villager.load = { resource: material, amount, plan: true };
                    }
                },
            };
        } else {
            waiting = `Waiting for ${material}`;
        }
    }

    return waiting;
}

/** Carts away an old place that has been ordered gone. */
function clearAway(world: World): Plan | null {
    for (const id of world.clearingSites.keys()) {
        const place = world.sites.find((entry) => entry.id === id);
        const key = `salvage:${id}`;
        const spot = place && !world.isClaimed(key) ? standNear(world, place, true) : null;

        if (place && spot) {
            return claiming(world, key, {
                ...simple("Clearing away an old place", spot, 4, () => world.clearOn(id, 4)),
                look: toward({ tx: place.tx, ty: place.ty, width: 1, height: 1 }),
            });
        }
    }

    return null;
}

function build(world: World, villager: Villager): Decision {
    const sites = [...world.settlement.buildings.values()]
        .filter((building) => building.site)
        .sort((a, b) => Number(!!b.site!.urgent) - Number(!!a.site!.urgent));
    let waiting = "";

    for (const building of sites) {
        const site = building.site!;

        if (site.blocked) {
            waiting = "Waiting for the way to be cleared";
            continue;
        }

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
                tile: depotTile(world, villager.walker.tile, material),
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
            return {
                ...simple("Building", standBy(world, building, villager.walker.tile), 4, () =>
                    world.workOn(building, 4),
                ),
                look: toward(building),
            };
        }
    }

    for (const building of world.settlement.buildings.values()) {
        const key = `raze:${building.id}`;

        if (building.razing && !building.fire && !world.isClaimed(key)) {
            return claiming(world, key, {
                ...simple("Taking a building down", standBy(world, building, villager.walker.tile), 4, () =>
                    world.razeOn(building, 4),
                ),
                look: toward(building),
            });
        }
    }

    const salvage = clearAway(world);

    if (salvage) {
        return salvage;
    }

    const paving = pave(world, villager);

    if (typeof paving !== "string") {
        return paving;
    }

    // With nobody to break stone, builders shift boulders out of their own way.
    const boulder = world.jobCount("stonecutter") ? null : nearestOrder(world, villager, false).best;

    if (boulder) {
        return takeDown(world, villager, "Clearing a boulder", boulder.order, boulder.stand, "stone");
    }

    return waiting || paving;
}

/** Takes what a villager is carrying where it belongs: to a building site, a road or to store. */
export function deliver(world: World, villager: Villager): Plan {
    const load = villager.load!;
    const target = load.site === undefined ? undefined : world.settlement.buildings.get(load.site);

    if (target?.site) {
        const material = load.resource as (typeof MATERIALS)[number];

        return {
            label: `Carrying ${load.resource} to the building site`,
            tile: standBy(world, target, villager.walker.tile),
            seconds: 0.8,
            facing: "up",
            look: toward(target),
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

    if (load.plan) {
        for (const entry of readyPlans(world, villager)) {
            const material = materialOf(entry.surface.cost);

            if (material === load.resource && entry.surface.cost[material] <= load.amount) {
                const plan = layTile(world, villager, entry);

                if (plan) {
                    return plan;
                }
            }
        }
    }

    // Whatever it was meant for is gone, so the goods go back into store.
    load.site = undefined;
    load.plan = false;

    const store = depot(world, villager.walker.tile, load.resource);

    return {
        label: `Carrying ${load.resource} to store`,
        cancel: () => {
            if (store) {
                world.claim(`depot:${store.id}`, 45);
            }
        },
        tile: depotTile(world, villager.walker.tile, load.resource),
        seconds: 0.8,
        facing: "up",
        busy: false,
        finish: () => {
            world.stock[load.resource] += load.amount;
            villager.load = null;
        },
    };
}

function attend(
    world: World,
    type: string,
    label: string,
    finish: () => void,
    none: string,
    seconds = 12,
): Decision {
    const places = world.settlement.finished(type);

    if (!places.length) {
        return none;
    }

    const place = world.rng.pick(places);

    return { ...simple(label, standBy(world, place), seconds, finish), look: toward(place) };
}

/** Builders and idle hands see to a failing hearth before anything else. */
function mend(world: World, villager: Villager): Plan | null {
    const hearth = world.finale.hearthOf(world);

    if (!world.finale.begun || !hearth || world.finale.data.hearth > 99 || world.stock.wood < MEND.wood) {
        return null;
    }

    const [x, y] = middleOf(hearth);
    const spot = standBy(world, hearth, villager.walker.tile);

    return {
        ...simple("Mending the hearth", spot, 11, () => {
            if (world.stock.wood >= MEND.wood) {
                world.stock.wood -= MEND.wood;
                world.finale.mend(MEND.health);
            }
        }),
        look: { x, y },
    };
}

export function decide(world: World, villager: Villager, job: Job): Decision {
    const home = depotTile(world, world.site);
    const urgent = job === "builder" || job === "idle" ? mend(world, villager) : null;

    if (urgent) {
        return urgent;
    }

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
            return patrol(world, villager);

        case "priest": {
            const temple = world.settlement.finished("temple").length > 0;

            return attend(
                world,
                temple ? "temple" : "shrine",
                temple ? "Studying at the temple" : "Studying at the shrine",
                () => {
                    world.stock.knowledge += world.chaos.band.study * (temple ? 1 : 0.5);
                },
                "There is no shrine or temple",
            );
        }

        case "flux-weaver":
            return attend(
                world,
                "flux-altar",
                "Drawing Flux",
                () => {
                    // Wilder times give up more Flux, and drawing it off takes some of the edge away.
                    const mist = world.conditions.violet ? 1 : 0;
                    const amount = YIELD.flux + (world.chaos.level >= 70 ? 1 : 0) + mist;

                    villager.load = { resource: "flux" as Resource, amount };
                    world.chaos.stir(-1);
                },
                "There is no Flux altar",
                DRAWING,
            );
        case "explorer":
            return "Resting between journeys";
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

/** Wardens drive off marked beasts that come near, and otherwise walk the most heated district. */
function patrol(world: World, villager: Villager): Decision {
    const beast = nearestBeast(world, 24);

    if (beast) {
        return confront(world, villager, beast, `Warding off a ${beast.beast.species}`, 0.08);
    }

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
        (building) => world.settlement.bedsIn(building) > 0,
    );
}
