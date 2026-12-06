import { readJson, writeJson } from "../core/storage";
import type { Start } from "../game/chronicle";
import type { WorldData } from "./data";
import { World } from "./world";

/** The world being played, and how it is kept between visits. */

const SAVE_KEY = "civ.save.v1";

/** Browser storage may be missing or refuse to be used. */
export function loadGame(): WorldData | null {
    return readJson<WorldData | null>(SAVE_KEY, null);
}

export function saveGame(world: World): boolean {
    if (world.gen.flat) {
        return false;
    }

    return writeJson(SAVE_KEY, world.save());
}

let current: World | null = null;

/** The world being played: the one in memory, else the saved one, else a new one. */
export function currentWorld(): World {
    if (!current) {
        const saved = loadGame();

        current = saved ? new World(saved.seed, saved) : new World("civ");
    }

    return current;
}

/** Takes up a saved game in place of the running one. */
export function loadWorld(data: WorldData): World {
    current = new World(data.seed, data);
    saveGame(current);

    return current;
}

export function newGame(seed: string, start?: Start): World {
    current = new World(seed, undefined, start);
    saveGame(current);

    return current;
}
