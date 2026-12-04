import * as art from "../../render/art/buildings";
import type { KeyGrid } from "../../render/pixels";
import type { SpriteDef } from "./types";

function structure(
    id: string,
    name: string,
    era: number,
    footprint: [number, number],
    paint: () => KeyGrid[],
    fps = 7,
    kind: "building" | "prop" = "building",
): SpriteDef {
    return { id, name, kind, era, footprint, fps, build: () => ({ idle: paint() }) };
}

export const BUILDING_SPRITES: SpriteDef[] = [
    structure("campfire", "Campfire", 1, [2, 1], art.campfire, 9),
    structure("hide-tent", "Hide Tent", 1, [3, 2], art.hideTent),
    structure("round-hut", "Thatched Hut", 2, [3, 2], art.roundHut),
    structure("cottage", "Cottage", 3, [3, 2], art.cottage, 5),
    structure("smithy", "Bronze Smithy", 3, [4, 2], art.smithy, 6),
    structure("temple", "Temple", 3, [4, 2], art.temple),
    structure("flux-altar", "Flux Altar", 3, [3, 2], art.fluxAltar, 7),
    structure("windmill", "Windmill", 5, [4, 2], art.windmill, 7),
    structure("workshop", "Steam Workshop", 7, [5, 2], art.workshop, 5),
];

export const PROP_SPRITES: SpriteDef[] = [
    structure("well", "Well", 2, [2, 1], art.well, 1, "prop"),
    structure("woodpile", "Woodpile", 1, [2, 1], art.woodpile, 1, "prop"),
    structure("lantern", "Lantern", 3, [1, 1], art.lantern, 5, "prop"),
    structure("crop-plot", "Wheat Plot", 2, [4, 2], art.cropPlot, 3, "prop"),
];
