import { DAY_SECONDS } from "../atmosphere/sky";
import { OUTBREAKS, spotNear, type OutbreakKind } from "../chaos/outbreaks";
import { inGrace } from "../game/calendar";
import {
    ANCHOR_UPKEEP,
    BURST,
    CALM_COST,
    FLUX_ERA,
    FLUX_ROOM,
    INFUSABLE,
    INFUSE_COST,
    INFUSE_UPKEEP,
    TAINT_FADE,
    TAINT_RISE,
    WARD_REACH,
    WARD_UPKEEP,
    WOKEN_FADE,
} from "../game/flux";
import { getSpriteDef } from "../render/sprites";
import { inUse, type Building, type Settlement } from "./settlement";
import type { Tile } from "./tiles";
import type { World } from "./world";

const nameOf = (building: Building) => getSpriteDef(building.type).name;

/** The vessels standing, in the order they are filled: vaults first, then the oldest. */
function vesselsOf(settlement: Settlement): Building[] {
    return [...settlement.buildings.values()]
        .filter((building) => FLUX_ROOM[building.type] && inUse(building))
        .sort((a, b) => FLUX_ROOM[b.type]! - FLUX_ROOM[a.type]! || a.id - b.id);
}

/** How much Flux there is room to keep quiet. */
export function fluxRoom(world: World): number {
    return vesselsOf(world.settlement).reduce((sum, vessel) => sum + FLUX_ROOM[vessel.type]!, 0);
}

export function looseFlux(world: World): number {
    return Math.max(0, world.stock.flux - fluxRoom(world));
}

/** What each vessel holds just now. */
export function fluxHeld(world: World): Map<number, number> {
    let left = world.stock.flux;

    return new Map(
        vesselsOf(world.settlement).map((vessel) => {
            const held = Math.min(left, FLUX_ROOM[vessel.type]!);

            left -= held;

            return [vessel.id, held];
        }),
    );
}

export function litWards(settlement: Settlement): Building[] {
    return settlement.finished("ward-stone").filter((ward) => !ward.dark && !ward.razing);
}

/** Whether a tile lies within the ring of a lit ward stone. */
export function warded(world: World, { tx, ty }: Tile): boolean {
    return litWards(world.settlement).some((ward) => Math.hypot(ward.tx - tx, ward.ty - ty) <= WARD_REACH);
}

/** Why a building cannot be fed with Flux just now, or null if it can. */
export function infuseBlock(world: World, building: Building): string | null {
    if (!INFUSABLE[building.type] || !inUse(building)) {
        return "Flux finds nothing to feed here";
    }

    if (world.era < FLUX_ERA) {
        return "Nobody knows how before the Hearth era";
    }

    if (building.woken) {
        return "It has woken, and must settle first";
    }

    return world.stock.flux < INFUSE_COST ? "Not enough Flux" : null;
}

export function infuse(world: World, id: number): boolean {
    const building = world.settlement.buildings.get(id);

    if (!building || building.infused || infuseBlock(world, building)) {
        return false;
    }

    world.stock.flux -= INFUSE_COST;
    building.infused = true;
    building.taint ??= 0;
    world.settlement.touch(building);

    return true;
}

/** Stops feeding a building. Its stain fades with time. */
export function starve(world: World, id: number): boolean {
    const building = world.settlement.buildings.get(id);

    if (!building?.infused) {
        return false;
    }

    building.infused = undefined;
    world.settlement.touch(building);

    return true;
}

function settle(world: World, building: Building) {
    building.woken = undefined;
    building.infused = undefined;
    building.taint = undefined;
    world.settlement.touch(building);
}

/** Pays to settle a woken building at once. */
export function calm(world: World, id: number): boolean {
    const building = world.settlement.buildings.get(id);

    if (!building?.woken || world.stock.flux < CALM_COST) {
        return false;
    }

    world.stock.flux -= CALM_COST;
    settle(world, building);
    world.log(`The ${nameOf(building)} is quiet again.`, "good");

    return true;
}

/** Opens a rift beside a place, if the ground and the wards allow one. */
function breach(world: World, at: Tile, kind: OutbreakKind): boolean {
    const spot = spotNear(world, at, 2, 5);

    return !!spot && !!world.chaos.outbreaks.start(world, kind, spot);
}

/** Changes the animal nearest a place into a marked one. */
function turnBeast(world: World, at: Tile): boolean {
    const distance = ({ walker }: (typeof world.creatures)[number]) =>
        Math.hypot(walker.tile.tx - at.tx, walker.tile.ty - at.ty);
    const [nearest] = world.creatures
        .filter((creature) => creature.alive && !creature.marked && creature.species !== "chicken")
        .filter((creature) => distance(creature) < 40)
        .sort((a, b) => distance(a) - distance(b));

    if (nearest) {
        world.wildlife.mark(nearest);
    }

    return !!nearest;
}

/** A building stained through: it stops working, and something comes of it. */
export function wake(world: World, building: Building) {
    building.woken = true;
    building.infused = undefined;
    building.taint = 1;
    world.settlement.touch(building);
    world.chaos.stir(3);
    world.log(`The infused ${nameOf(building)} has woken. It will not work until it settles.`, "bad");

    const rift = () =>
        breach(
            world,
            building,
            world.rng.pick(["leak", "timepocket", "bloom", "hollow", "echo", "silence"] as const),
        );
    const beast = () => turnBeast(world, building);

    // Either may find nothing to take hold of, and then it is the other.
    if (world.rng.chance(0.5)) {
        void (rift() || beast());
    } else {
        void (beast() || rift());
    }
}

/** Takes a day's share of Flux, if there is enough of it. */
function drink(world: World, amount: number): boolean {
    if (world.stock.flux < amount) {
        return false;
    }

    world.stock.flux -= amount;

    return true;
}

function tendWards(world: World, days: number) {
    for (const ward of world.settlement.finished("ward-stone")) {
        const dark = !drink(world, WARD_UPKEEP * days);

        if (dark !== !!ward.dark) {
            ward.dark = dark || undefined;

            if (dark) {
                world.log("A ward stone has gone dark for want of Flux.", "bad");
            }
        }
    }
}

function tendInfusions(world: World, days: number) {
    for (const building of world.settlement.buildings.values()) {
        if (building.woken) {
            building.taint = (building.taint ?? 1) - WOKEN_FADE * days;

            if (building.taint <= 0) {
                settle(world, building);
                world.log(`The ${nameOf(building)} has settled.`, "good");
            }
        } else if (building.infused) {
            if (!inUse(building) || !drink(world, INFUSE_UPKEEP * days)) {
                building.infused = undefined;
                world.settlement.touch(building);
                world.log(`The ${nameOf(building)} is no longer fed with Flux.`);
                continue;
            }

            building.taint = (building.taint ?? 0) + TAINT_RISE * days;

            if (building.taint >= 1) {
                wake(world, building);
            }
        } else if (building.taint) {
            building.taint = Math.max(0, building.taint - TAINT_FADE * days) || undefined;
        }
    }
}

/** Anchored rifts held by no ward must be paid for, or they break loose. */
function tendAnchors(world: World, days: number) {
    for (const rift of world.chaos.outbreaks.anchored) {
        if (!warded(world, rift) && !drink(world, ANCHOR_UPKEEP * days)) {
            world.chaos.outbreaks.breakLoose(rift);
            world.log(
                `The anchored ${OUTBREAKS[rift.kind].name.toLowerCase()} has broken loose.`,
                "bad",
                rift.id,
            );
        }
    }
}

export function burst(world: World, vessel: Building) {
    const held = fluxHeld(world).get(vessel.id) ?? 0;

    world.stock.flux -= held / 2;
    world.chaos.stir(4);
    world.chaos.scar(vessel.tx, vessel.ty, 0.4);
    world.log(`A brimming ${nameOf(vessel).toLowerCase()} has burst.`, "bad");
    breach(world, vessel, "leak");
}

function strain(world: World, days: number) {
    if (inGrace(world.elapsed)) {
        return;
    }

    const chance = (BURST.calm + (world.chaos.level / 100) * (BURST.wild - BURST.calm)) * days;

    for (const [id, held] of fluxHeld(world)) {
        const vessel = world.settlement.buildings.get(id)!;

        if (held >= FLUX_ROOM[vessel.type]! - 0.5 && world.rng.chance(chance)) {
            burst(world, vessel);

            return;
        }
    }
}

export function updateFlux(world: World, delta: number) {
    const days = delta / DAY_SECONDS;

    tendWards(world, days);
    tendInfusions(world, days);
    tendAnchors(world, days);
    strain(world, days);
}
