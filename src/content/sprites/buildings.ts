import * as art from "../../render/art/buildings";
import { cairn, greatHall } from "../../render/art/wonders";
import type { KeyGrid } from "../../render/pixels";
import { fieldFrames } from "../../render/art/crops";
import type { SpriteDef } from "./types";

type Extras = Pick<SpriteDef, "door" | "lights" | "placement" | "fps">;

/** Light colours: hearth fire, window glow and raw Flux. */
const FIRE = 0xff8a3c;
const WINDOW = 0xffc97a;
const FLUX = 0xe86ad8;

/** A grid as in a mirror, which turns a western way in into an eastern one. */
function mirrored(grid: KeyGrid): KeyGrid {
    const pixels = grid.pixels.map((_, index) => {
        const x = index % grid.width;

        return grid.pixels[index - x + grid.width - 1 - x]!;
    });

    return { ...grid, pixels };
}

/**
 * The animations of a building with a way in, by which way that faces: "n" is
 * seen from behind, "w" and "e" side on. Anything else faces the viewer.
 */
function turning(id: string, footprint: [number, number], paint: SpriteDef["build"]): SpriteDef["build"] {
    return (facing) => {
        if (facing === "n") {
            return { idle: art.fromBehind(() => paint().idle!) };
        }

        if (facing === "w" || facing === "e") {
            // The altar is much the same from any side.
            if (id === "flux-altar" || id === "well") {
                return paint();
            }

            const [width, depth] = footprint;
            const side = art.sideOn(id, depth, width);

            return { idle: facing === "w" ? side : side.map(mirrored) };
        }

        return paint();
    };
}

function structure(
    id: string,
    name: string,
    era: number,
    footprint: [number, number],
    paint: SpriteDef["build"],
    extras: Partial<Extras> = {},
    kind: "building" | "prop" = "building",
): SpriteDef {
    const build = extras.door === undefined ? paint : turning(id, footprint, paint);

    return { id, name, kind, era, footprint, fps: 7, placement: "foundation", build, ...extras };
}

const idle = (paint: () => ReturnType<typeof art.well>) => () => ({ idle: paint() });

export const BUILDING_SPRITES: SpriteDef[] = [
    structure("campfire", "Campfire", 1, [2, 1], idle(art.campfire), {
        fps: 9,
        placement: "ground",
        lights: [{ x: 0, up: 10, radius: 70, color: FIRE, flicker: 1 }],
    }),
    structure("storehouse", "Storehouse", 1, [3, 2], idle(art.storehouse), {
        door: 0,
        lights: [{ x: 0, up: 22, radius: 30, color: WINDOW }],
    }),
    structure("hide-tent", "Hide Tent", 1, [3, 2], idle(art.hideTent), {
        door: 0,
        lights: [{ x: 0, up: 8, radius: 30, color: FIRE, flicker: 0.6 }],
    }),
    structure("round-hut", "Thatched Hut", 2, [3, 2], idle(art.roundHut), {
        door: -3,
        lights: [{ x: -3, up: 10, radius: 34, color: WINDOW }],
    }),
    structure("cottage", "Cottage", 3, [3, 2], idle(art.cottage), {
        door: 0,
        fps: 5,
        lights: [
            { x: -13, up: 14, radius: 34, color: WINDOW },
            { x: 13, up: 14, radius: 34, color: WINDOW },
        ],
    }),
    structure("smithy", "Bronze Smithy", 3, [4, 2], idle(art.smithy), {
        door: 4,
        fps: 6,
        lights: [
            { x: -21, up: 10, radius: 52, color: FIRE, flicker: 1 },
            { x: 22, up: 14, radius: 30, color: WINDOW },
        ],
    }),
    structure("shrine", "Shrine", 2, [2, 1], idle(art.shrine), {
        fps: 3,
        door: 0,
        lights: [{ x: 0, up: 8, radius: 38, color: FLUX, flicker: 0.4 }],
    }),
    structure("temple", "Temple", 3, [4, 2], idle(art.temple), {
        door: 0,
        lights: [{ x: 0, up: 16, radius: 60, color: FIRE, flicker: 0.5 }],
    }),
    structure("flux-altar", "Flux Altar", 3, [3, 2], idle(art.fluxAltar), {
        door: 0,
        lights: [{ x: 0, up: 34, radius: 72, color: FLUX, flicker: 0.8 }],
    }),
    structure("windmill", "Windmill", 3, [4, 2], idle(art.windmill), {
        door: -2,
        lights: [{ x: 0, up: 24, radius: 32, color: WINDOW }],
    }),
    structure("workshop", "Workshop", 3, [5, 2], idle(art.workshop), {
        door: 2,
        fps: 5,
        lights: [
            { x: -25, up: 14, radius: 34, color: WINDOW },
            { x: -12, up: 14, radius: 34, color: WINDOW },
            { x: 16, up: 14, radius: 34, color: WINDOW },
            { x: 29, up: 14, radius: 34, color: WINDOW },
        ],
    }),
];

/** The stages of a great work, and the work finished. */
const raised = (stage: (done: number) => KeyGrid[]) => () => ({
    stage0: stage(0),
    stage1: stage(1),
    stage2: stage(2),
    idle: stage(3),
});

export const PROP_SPRITES: SpriteDef[] = [
    structure("cairn", "Great Cairn", 1, [3, 2], raised(cairn), {
        fps: 4,
        placement: "ground",
        lights: [{ x: 0, up: 30, radius: 46, color: FIRE, flicker: 0.3 }],
    }),
    structure("great-hall", "Great Hall", 2, [4, 3], raised(greatHall), {
        fps: 5,
        placement: "ground",
        lights: [
            { x: -18, up: 14, radius: 40, color: WINDOW },
            { x: 18, up: 14, radius: 40, color: WINDOW },
        ],
    }),
    structure(
        "totem",
        "Totem",
        1,
        [2, 1],
        idle(art.totem),
        { fps: 2, placement: "ground", lights: [{ x: 0, up: 28, radius: 26, color: FIRE, flicker: 0.3 }] },
        "prop",
    ),
    structure("granary", "Granary", 2, [3, 2], idle(art.granary), { fps: 1, door: 0 }, "building"),
    structure("well", "Well", 2, [2, 1], idle(art.well), { fps: 1 }, "prop"),
    structure("woodpile", "Woodpile", 1, [2, 1], idle(art.woodpile), { fps: 1, placement: "ground" }, "prop"),
    structure(
        "crop-plot",
        "Field",
        1,
        [4, 2],
        () => ({
            // The plain names are wheat; other crops carry theirs in front.
            idle: art.cropStage("ripe"),
            growing: art.cropStage("growing"),
            sown: art.cropStage("sown"),
            ...Object.fromEntries(
                (["turnip", "barley", "pumpkin", "maize", "rice"] as const).flatMap((kind) =>
                    (["ripe", "growing", "sown"] as const).map((stage) => [
                        `${kind}-${stage}`,
                        fieldFrames(kind, stage),
                    ]),
                ),
            ),
        }),
        { fps: 3, placement: "ground" },
        "prop",
    ),
    structure(
        "lantern",
        "Lantern",
        1,
        [1, 1],
        idle(art.lantern),
        { fps: 2, placement: "street", lights: [{ x: 0, up: 21, radius: 70, color: FIRE, flicker: 0.5 }] },
        "prop",
    ),
    structure(
        "market-stall",
        "Market Stall",
        2,
        [2, 1],
        idle(art.marketStall),
        { fps: 1, placement: "street", lights: [{ x: -3, up: 16, radius: 32, color: WINDOW }] },
        "prop",
    ),
    structure("signpost", "Signpost", 1, [1, 1], idle(art.signpost), { fps: 1, placement: "street" }, "prop"),
];
