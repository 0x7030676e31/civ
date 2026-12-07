import { DISTRICTS, SERVING, type Service } from "../balance/districts";
import { SCENERY } from "../game/resources";
import { boostOf, inUse, type Building } from "./settlement";
import type { Tile } from "./tiles";
import type { World } from "./world";

/** The tile at the middle of a building, for working out how far its reach goes. */
export function centreOf(building: Building): Tile {
    return { tx: building.tx + building.width / 2, ty: building.ty + building.height / 2 };
}

/** How far a building reaches, in tiles: its own, widened by being enlarged, fed with Flux, and by what is known. */
export function radiusOf(world: World, building: Building): number {
    const serving = SERVING[building.type];

    if (!serving) {
        return 0;
    }

    const level = building.level ?? 1;
    const widened =
        1 +
        DISTRICTS.perLevel * (level - 1) +
        (building.infused ? DISTRICTS.infused : 0) +
        (world.has("planning") ? DISTRICTS.planning : 0);

    return serving.radius * widened;
}

/** Whether a tile lies within a building's reach. */
export function reaches(world: World, building: Building, tile: Tile): boolean {
    const centre = centreOf(building);

    return Math.hypot(centre.tx - tile.tx, centre.ty - tile.ty) <= radiusOf(world, building);
}

/**
 * What the finished buildings of a kind come to for one place: those that reach it, each counted
 * by what it is worth (an infused one twice, a woken one not at all), the best of them up to a number.
 */
export function strengthAt(world: World, type: string, tile: Tile, most = Infinity): number {
    return world.settlement
        .finished(type)
        .filter((building) => reaches(world, building, tile))
        .map(boostOf)
        .sort((a, b) => b - a)
        .slice(0, most)
        .reduce((sum, boost) => sum + boost, 0);
}

/** The buildings that count as the settlement, for how much of it a service touches. */
function weighty(world: World): Building[] {
    return [...world.settlement.buildings.values()].filter(
        (building) => inUse(building) && !SCENERY.includes(building.type),
    );
}

/** The share of the settlement within a building's reach, 0 to 1, and for markets, of the homes. */
export function share(world: World, building: Building): number {
    const homes = SERVING[building.type]?.service === "trade";
    const among = weighty(world).filter((entry) => !homes || world.settlement.bedsIn(entry) > 0);

    if (!among.length) {
        return 0;
    }

    const centre = centreOf(building);
    const radius = radiusOf(world, building);
    const near = among.filter((entry) => {
        const at = centreOf(entry);

        return Math.hypot(at.tx - centre.tx, at.ty - centre.ty) <= radius;
    });

    return near.length / among.length;
}

/** What a calming building is worth where it stands: its worth times how much of the settlement it reaches. */
export function calmOf(world: World, building: Building): number {
    return boostOf(building) * Math.max(DISTRICTS.floor, share(world, building));
}

/** Every finished building that serves in one way, for drawing what is covered. */
export function servicing(world: World, service: Service): Building[] {
    return [...world.settlement.buildings.values()].filter(
        (building) => SERVING[building.type]?.service === service && inUse(building),
    );
}

/** The best few of a kind of calming building, by what each is worth where it stands, added up. */
export function calmSum(world: World, type: string, most: number): number {
    return world.settlement
        .finished(type)
        .map((building) => calmOf(world, building))
        .sort((a, b) => b - a)
        .slice(0, most)
        .reduce((sum, worth) => sum + worth, 0);
}
