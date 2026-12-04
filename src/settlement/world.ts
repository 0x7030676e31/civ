import { Sky } from "../atmosphere/sky";
import { createRng } from "../core/rng";
import { WorldGen } from "../world/worldgen";
import type { Season } from "../content/palette";
import { CALM, conditionsOf, type Conditions } from "./conditions";
import { spawnFish, type Fish } from "./fish";
import { spawnVillagers, type Villager } from "./people";
import { Settlement } from "./settlement";
import { TerrainMap } from "./terrainMap";
import type { Tile } from "./tiles";
import { findSite, foundVillage, siteClearing } from "./village";
import { spawnCreatures, type Creature } from "./wildlife";

/** Water tiles beside dry land, where fishers can stand. */
function findShore(terrain: TerrainMap, center: Tile): Tile[] {
    const shore: Tile[] = [];

    for (let dy = -22; dy <= 22; dy++) {
        for (let dx = -30; dx <= 30; dx++) {
            const tx = center.tx + dx;
            const ty = center.ty + dy;
            const land = terrain.at(tx, ty);

            if (!land.water && !land.steep && terrain.at(tx, ty + 1).water) {
                shore.push({ tx, ty });
            }
        }
    }

    return shore;
}

/**
 * One generated world and everything living in it. It lives outside React and the
 * renderer, so buildings survive switching between views.
 */
export class World {
    readonly gen: WorldGen;
    readonly terrain: TerrainMap;
    readonly settlement: Settlement;
    readonly site: Tile;
    readonly villagers: Villager[];
    readonly creatures: Creature[];
    readonly fish: Fish[];
    readonly sky: Sky;
    /** What the sky is doing to life in the world right now. */
    conditions: Conditions = CALM;
    /** Where the camera was left, so that it can be restored. */
    view: { x: number; y: number; zoom: number } | null = null;

    private shore: Tile[];

    constructor(readonly seed: string) {
        this.gen = new WorldGen(seed);
        this.sky = new Sky(this.gen.seed);
        this.site = findSite(this.gen);
        this.terrain = new TerrainMap(this.gen, [siteClearing(this.site)]);
        this.settlement = new Settlement(this.terrain);

        const rng = createRng(this.gen.seed ^ 0x5e77);

        foundVillage(this.settlement, this.site, rng);
        this.villagers = spawnVillagers(this.settlement, this.site, rng);
        this.creatures = spawnCreatures(this.settlement, this.site, rng);
        this.fish = spawnFish(this.terrain, this.site, rng);
        this.shore = findShore(this.terrain, this.site);
    }

    update(delta: number, season: Season) {
        this.sky.update(delta, season);

        const conditions = conditionsOf(this.sky);

        this.conditions = conditions;

        for (const villager of this.villagers) {
            villager.update(this.settlement, this.shore, this.site, conditions, delta);
        }

        for (const creature of this.creatures) {
            creature.update(this.settlement, conditions, delta);
        }

        // At most a couple of fish are ever out of the water at once.
        let airborne = this.fish.filter((fish) => fish.leap !== null).length;

        for (const fish of this.fish) {
            const was = fish.leap;

            fish.update(this.terrain, conditions.leaping, airborne < 2, delta);

            if (was === null && fish.leap !== null) {
                airborne++;
            }
        }
    }
}

let current: World | null = null;

export function openWorld(seed: string): World {
    if (current?.seed !== seed) {
        current = new World(seed);
    }

    return current;
}
