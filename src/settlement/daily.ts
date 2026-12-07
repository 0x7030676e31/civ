/*
 * What each day asks of a settlement: food eaten and spoiled, firewood burned, repairs made, crops grown and
 * the hazards of night and morning. They run on a world, and keep their own count in `world.daily`.
 */

import type { World } from "./world";

import { DAY_SECONDS } from "../atmosphere/sky";
import { within } from "../chaos/outbreaks";
import { calmSum } from "./districts";

import { getSpriteDef } from "../render/sprites";

import { inGrace } from "../game/calendar";
import { MIDDAY } from "../balance/village";
import { foodIn, FOODS, rulesFor, SCENERY } from "../game/resources";

import { CROPS } from "../game/crops";
import { ROT, UPKEEP, WINTER } from "../balance/hardship";

import { spoilRate, STORABLE } from "../game/storage";

import { boostOf, placementOf } from "./settlement";

import { PERKS } from "../game/chronicle";

/** Whatever has no room lies outside and is slowly lost. */
export function spoil(world: World, delta: number) {
    if (inGrace(world.elapsed)) {
        return;
    }

    const granaries = world.settlement.strength("granary", 3);

    for (const resource of FOODS) {
        const keeping =
            (world.has("smoking") ? 0.5 : 1) *
            (1 - granaries * 0.15) *
            (world.boon("granary") ? PERKS.granaryRot : 1);

        world.stock[resource] *= 1 - (ROT * keeping * delta) / DAY_SECONDS;
    }

    for (const resource of STORABLE) {
        const over = world.stock[resource] - world.capacity(resource);

        if (over <= 0) {
            continue;
        }

        const smoked = world.has("smoking") && FOODS.includes(resource) ? 0.5 : 1;

        world.stock[resource] -= over * Math.min(1, (spoilRate(resource) * smoked * delta) / DAY_SECONDS);

        if (over > 25 && world.elapsed - world.daily.toldSpoil > DAY_SECONDS) {
            world.daily.toldSpoil = world.elapsed;
            world.log(`There is no room for the ${resource}: it is spoiling outside.`, "bad");
        }
    }
}

/** Street items with no path beside them fall into disrepair and in the end fall down. */
export function wear(world: World, delta: number) {
    for (const building of [...world.settlement.buildings.values()]) {
        if (placementOf(building.type) !== "street" || building.site) {
            continue;
        }

        if (world.settlement.hasPathBy(building.tx, building.ty)) {
            building.decay = undefined;
            continue;
        }

        const name = getSpriteDef(building.type).name;

        if (building.decay === undefined) {
            world.log(`The ${name} has lost its path and is falling into disrepair.`, "bad");
        }

        building.decay = (building.decay ?? 0) + delta / (DAY_SECONDS * 2);

        if (building.decay >= 1) {
            const { cost } = rulesFor(building.type);

            world.stock.wood += Math.floor(cost.wood / 2);
            world.stock.stone += Math.floor(cost.stone / 2);
            world.settlement.demolish(building.tx, building.ty);
            world.log(`The ${name} has collapsed for want of a path.`, "bad");
        }
    }
}

/** Winter burns wood, and without it the cold gets at people. */
export function warm(world: World, delta: number) {
    const burned =
        (world.villagers.length *
            WINTER.firewood *
            (world.boon("wintering") ? PERKS.winterFirewood : 1) *
            delta) /
        DAY_SECONDS;

    if (world.stock.wood >= burned) {
        world.stock.wood -= burned;
        world.daily.chilled = 0;

        return;
    }

    world.stock.wood = 0;
    world.daily.chilled += delta / DAY_SECONDS;

    if (world.daily.chilled >= WINTER.bite && world.villagers.length) {
        world.daily.chilled = 0;
        world.injure(world.rng.pick(world.villagers), "was bitten by the cold");
    }
}

/** Wood every standing building asks for in repairs of a morning. */
export function upkeepOf(world: World): number {
    const standing = [...world.settlement.buildings.values()].filter(
        (building) => !building.site && building.type !== "campfire" && !SCENERY.includes(building.type),
    );

    return Math.ceil(standing.length * UPKEEP.wood);
}

/** Takes the morning's repairs out of the stores. What cannot be mended stops working. */
export function repair(world: World) {
    const wanted = upkeepOf(world);

    if (world.stock.wood >= wanted) {
        world.stock.wood -= wanted;

        return;
    }

    let idle = Math.ceil((wanted - world.stock.wood) / UPKEEP.idles);

    world.stock.wood = 0;

    const worn = [...world.settlement.buildings.values()].filter(
        (building) =>
            !building.site &&
            !building.stilled &&
            building.type !== "campfire" &&
            !SCENERY.includes(building.type),
    );
    const names: string[] = [];

    while (idle-- > 0 && worn.length) {
        const [building] = worn.splice(world.rng.int(0, worn.length - 1), 1);

        building!.stilled = { until: world.elapsed + DAY_SECONDS, by: "wear" };
        names.push(getSpriteDef(building!.type).name.toLowerCase());
    }

    if (names.length) {
        world.chaos.stir(names.length);
        world.log(`There was no wood for repairs. Out of use today: ${names.join(", ")}.`, "bad");
    }
}

export function eat(world: World, delta: number) {
    if (world.season === "winter" && !inGrace(world.elapsed)) {
        warm(world, delta);
    }

    const needed = (world.appetite * delta) / DAY_SECONDS;
    const wanted = needed - world.loseFood(needed);

    const days = delta / DAY_SECONDS;

    world.hunger =
        wanted > needed * 0.01
            ? world.hunger + days * (wanted / needed)
            : Math.max(0, world.hunger - days * 2);

    const hungry = world.hunger > 0.08;

    // Said once a day at most, however often the stores run dry and fill again.
    if (hungry && !world.daily.wasHungry && world.elapsed - world.daily.toldHunger > DAY_SECONDS) {
        world.daily.toldHunger = world.elapsed;
        world.log(
            inGrace(world.elapsed)
                ? "The food has run out. Nobody leaves yet, but act soon."
                : "The food has run out!",
            "bad",
        );
    }

    world.daily.wasHungry = hungry;

    if (inGrace(world.elapsed)) {
        // Hunger is never banked up against the day the grace ends.
        world.hunger = Math.min(world.hunger, 0.5);

        return;
    }

    if (world.hunger > 1 && world.villagers.length) {
        const leaver =
            world.villagers.find((villager) => villager.job === "idle") ?? world.rng.pick(world.villagers);

        world.hunger -= 0.5;
        world.remove(leaver, `${leaver.name} has left: there was nothing to eat.`);
    }
}

export function growCrops(world: World, delta: number) {
    // Nothing grows while the land is turned.
    if (world.finale.trial === "turning") {
        return;
    }

    const rate = { spring: 0.5, summer: 0.65, autumn: 0.4, winter: 0 }[world.season];
    const rained = world.sky.now.rain > 0.3 ? 1.5 : 1;
    const battered = world.conditions.storm && !inGrace(world.elapsed) ? 0.4 : 0;
    const choked = world.conditions.ash ? 0.5 : 1;
    const blighted = world.chaos.outbreaks.active.filter((entry) => entry.kind === "blight");
    const frozen = world.chaos.outbreaks.active.filter((entry) => entry.kind === "timepocket");
    const hastened = world.chaos.outbreaks.anchored.filter((entry) => entry.kind === "timepocket");

    for (const plot of world.settlement.finished("crop-plot")) {
        const { crop } = plot;

        if (!crop || crop.loads > 0) {
            continue;
        }

        const kind = CROPS[crop.kind ?? "wheat"];
        const seasonal = world.season === "winter" ? kind.hardiness * 0.5 : rate;
        const rotting = blighted.some((entry) => within(entry, plot.tx + 1, plot.ty));
        const watered = world.has("irrigation") ? 1.25 : 1;
        const chilled = frozen.some((entry) => within(entry, plot.tx + 1, plot.ty));
        // Time runs on inside an anchored pocket, whatever the season outside.
        const warmth = hastened.some((entry) => within(entry, plot.tx + 1, plot.ty))
            ? Math.max(seasonal, 0.5) * 3
            : seasonal;
        const growth = rotting
            ? -0.4
            : battered
              ? -battered
              : chilled
                ? -0.3
                : warmth * kind.pace * rained * choked * watered * boostOf(plot);

        crop.growth = Math.max(0, crop.growth + (growth * delta) / DAY_SECONDS);

        if (crop.growth >= 1) {
            crop.growth = 0;
            crop.loads = crop.second ? 5 : 4;
        }
    }
}

/** Troubles that only begin once the grace period is over. */
export function hazards(world: World, delta: number) {
    const nightfall = world.conditions.night && !world.daily.wasNight;
    const morning = !world.conditions.night && world.daily.wasNight;

    world.daily.wasNight = world.conditions.night;

    const early = world.sky.hour < MIDDAY;
    const midday = world.daily.wasMorning && !early;

    world.daily.wasMorning = early;

    if (morning || midday) {
        world.welcome();
    }

    if (inGrace(world.elapsed)) {
        return;
    }

    if (morning && !world.finale.begun) {
        repair(world);
    }

    if (
        !world.finale.begun &&
        world.conditions.storm &&
        world.settlement.roads.size &&
        world.rng.chance(delta / 100)
    ) {
        const roads = [...world.settlement.roads];
        const [key, tier] = roads[world.rng.int(0, roads.length - 1)]!;
        // Gravel holds out half the time, stone always.
        const holds = tier === 3 || (tier === 2 && world.rng.chance(0.5));

        if (!holds && world.settlement.washOut(key)) {
            world.log("The storm washed out a stretch of road.", "bad");
        }
    }

    if (nightfall && world.creatures.some((creature) => creature.species === "wolf" && !creature.deadUntil)) {
        const lanterns = calmSum(world, "lantern", 8);

        if (
            world.rng.chance(
                world.chaos.level / 130 / (1 + lanterns * 0.25 + world.jobCount("warden") * 0.5),
            ) &&
            foodIn(world.stock) > 1
        ) {
            world.loseFood(8);

            world.log("Wolves raided the stores in the night. Lanterns keep them wary.", "bad");
        }
    }
}
