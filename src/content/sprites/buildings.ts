import * as art from "../../render/art/buildings";
import { onPlot, withForecourt } from "../../render/art/yards";
import { cairn, greatHall } from "../../render/art/wonders";
import { fluxJar, wardStone } from "../../render/art/flux";
import { cookPot, hearth, logSeat } from "../../render/art/hearth";
import type { KeyGrid } from "../../render/pixels";
import { fields, raised, TURNED, vault } from "./turned";
import type { LightSource, SpriteDef } from "./types";

type Extras = Pick<
    SpriteDef,
    "door" | "lights" | "sideLights" | "sideFootprint" | "placement" | "fps" | "open"
>;

/** Light colours: hearth fire, window glow and raw Flux. */
const FIRE = 0xff8a3c;
const WINDOW = 0xffc97a;
const FLUX = 0xe86ad8;

/** The glow of the workshop's windows once it is turned. */
const SIDE_WINDOWS: LightSource[] = [-13, 0, 13].map((x) => ({ x, up: 27, radius: 30, color: WINDOW }));

/** A grid as in a mirror, which turns a western way in into an eastern one. */
function mirrored(grid: KeyGrid): KeyGrid {
    const pixels = grid.pixels.map((_, index) => {
        const x = index % grid.width;

        return grid.pixels[index - x + grid.width - 1 - x]!;
    });

    return { ...grid, pixels };
}

/** A building as it stands with its way in to the west, before it is set on its plot. */
function sideView(id: string, front: () => KeyGrid[]): KeyGrid[] {
    switch (id) {
        // Round, or open on every side: only the door goes out of sight.
        case "round-hut":
        case "windmill":
        case "flux-altar":
            return art.fromAside(front);
        case "workshop":
            return art.workshopSide();
        case "shrine":
            return art.shrineSide();
        default:
            return art.sideOn(id);
    }
}

/**
 * The animations of a building with a way in, by which way that faces: "n" is
 * seen from behind, "w" and "e" side on. Anything else faces the viewer.
 */
function turning(
    id: string,
    footprint: [number, number],
    sideFootprint: [number, number] | undefined,
    paint: SpriteDef["build"],
): SpriteDef["build"] {
    return (facing) => {
        if (facing === "n") {
            return {
                idle: withForecourt(
                    id,
                    art.fromBehind(() => paint().idle!),
                    footprint[0],
                ),
            };
        }

        if (facing === "w" || facing === "e") {
            const [width, depth] = sideFootprint ?? [footprint[1], footprint[0]];
            const side = sideView(id, () => paint().idle!);
            // No deeper than from the front, its things stand about it as they do there.
            const west =
                depth === footprint[1] ? withForecourt(id, side, width) : onPlot(id, side, width, depth);

            return { idle: facing === "w" ? west : west.map(mirrored) };
        }

        return { idle: withForecourt(id, paint().idle!, footprint[0]) };
    };
}

/** The same for a thing with no doorway, drawn side on or from behind where that differs. */
function spinning(id: string, paint: SpriteDef["build"]): SpriteDef["build"] {
    return (facing) => {
        const view = facing === "e" ? "w" : facing === "n" || facing === "w" ? facing : null;
        const turned = view && TURNED[id]?.[view];

        if (!turned) {
            return paint();
        }

        const animations = turned();

        return facing === "e"
            ? Object.fromEntries(
                  Object.entries(animations).map(([name, frames]) => [name, frames.map(mirrored)]),
              )
            : animations;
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
    const build =
        extras.door === undefined ? spinning(id, paint) : turning(id, footprint, extras.sideFootprint, paint);

    return {
        id,
        name,
        kind,
        era,
        footprint,
        fps: 7,
        placement: "foundation",
        build,
        ...extras,
    };
}

const idle = (paint: () => ReturnType<typeof art.well>) => () => ({ idle: paint() });

export const BUILDING_SPRITES: SpriteDef[] = [
    structure("campfire", "Campfire", 1, [3, 2], idle(hearth), {
        fps: 9,
        placement: "ground",
        open: true,
        sideFootprint: [3, 2],
        lights: [{ x: 0, up: 18, radius: 110, color: FIRE, flicker: 1 }],
    }),
    structure("storehouse", "Storehouse", 1, [3, 2], idle(art.storehouse), {
        door: 0,
        lights: [{ x: 0, up: 30, radius: 30, color: WINDOW }],
        sideFootprint: [3, 2],
        sideLights: [{ x: 7, up: 18, radius: 30, color: WINDOW }],
    }),
    structure("hide-tent", "Hide Tent", 1, [3, 2], idle(art.hideTent), {
        door: 0,
        lights: [
            { x: 0, up: 16, radius: 30, color: FIRE, flicker: 0.6 },
            { x: -16, up: 6, radius: 30, color: FIRE, flicker: 1 },
        ],
        sideFootprint: [3, 2],
        sideLights: [{ x: -16, up: 6, radius: 30, color: FIRE, flicker: 1 }],
    }),
    structure("round-hut", "Thatched Hut", 2, [3, 2], idle(art.roundHut), {
        door: -3,
        lights: [{ x: -3, up: 18, radius: 34, color: WINDOW }],
        sideFootprint: [3, 2],
        sideLights: [],
    }),
    structure("cottage", "Cottage", 3, [3, 2], idle(art.cottage), {
        door: 0,
        fps: 5,
        lights: [
            { x: -13, up: 22, radius: 34, color: WINDOW },
            { x: 13, up: 22, radius: 34, color: WINDOW },
        ],
        sideFootprint: [3, 2],
        sideLights: [{ x: 0, up: 18, radius: 38, color: WINDOW }],
    }),
    structure("smithy", "Bronze Smithy", 3, [4, 2], idle(art.smithy), {
        door: 4,
        fps: 6,
        lights: [
            { x: -21, up: 18, radius: 52, color: FIRE, flicker: 1 },
            { x: 22, up: 22, radius: 30, color: WINDOW },
        ],
        sideFootprint: [3, 3],
        sideLights: [{ x: -7, up: 19, radius: 52, color: FIRE, flicker: 1 }],
    }),
    structure("shrine", "Shrine", 2, [2, 1], idle(art.shrine), {
        fps: 3,
        door: 0,
        lights: [{ x: 0, up: 16, radius: 38, color: FLUX, flicker: 0.4 }],
        sideLights: [{ x: 0, up: 15, radius: 38, color: FLUX, flicker: 0.4 }],
    }),
    structure("temple", "Temple", 3, [4, 2], idle(art.temple), {
        door: 0,
        lights: [
            { x: 0, up: 24, radius: 60, color: FIRE, flicker: 0.5 },
            { x: -17, up: 17, radius: 28, color: FIRE, flicker: 1 },
            { x: 17, up: 17, radius: 28, color: FIRE, flicker: 1 },
        ],
        sideFootprint: [3, 3],
        sideLights: [
            { x: -15, up: 17, radius: 28, color: FIRE, flicker: 1 },
            { x: 15, up: 17, radius: 28, color: FIRE, flicker: 1 },
        ],
    }),
    structure("flux-altar", "Flux Altar", 3, [3, 2], idle(art.fluxAltar), {
        door: 0,
        lights: [{ x: 0, up: 42, radius: 72, color: FLUX, flicker: 0.8 }],
        sideFootprint: [3, 2],
    }),
    structure("windmill", "Windmill", 3, [4, 2], idle(art.windmill), {
        door: -2,
        lights: [{ x: 0, up: 32, radius: 32, color: WINDOW }],
        sideFootprint: [3, 3],
        sideLights: [{ x: 0, up: 37, radius: 32, color: WINDOW }],
    }),
    structure("workshop", "Workshop", 3, [5, 2], idle(art.workshop), {
        door: 2,
        fps: 5,
        lights: [
            { x: -25, up: 22, radius: 34, color: WINDOW },
            { x: -12, up: 22, radius: 34, color: WINDOW },
            { x: 16, up: 22, radius: 34, color: WINDOW },
            { x: 29, up: 22, radius: 34, color: WINDOW },
        ],
        sideFootprint: [3, 3],
        sideLights: SIDE_WINDOWS,
    }),
];

export const PROP_SPRITES: SpriteDef[] = [
    structure(
        "log-seat",
        "Log Seat",
        1,
        [2, 1],
        () => ({ idle: logSeat("s") }),
        { fps: 1, placement: "ground" },
        "prop",
    ),
    structure(
        "cook-pot",
        "Cooking Pot",
        1,
        [1, 1],
        () => ({ idle: cookPot() }),
        {
            fps: 6,
            placement: "ground",
            open: true,
            lights: [{ x: 0, up: 6, radius: 26, color: FIRE, flicker: 0.8 }],
        },
        "prop",
    ),
    structure(
        "flux-jar",
        "Flux Jar",
        2,
        [1, 1],
        () => ({ idle: fluxJar("empty"), half: fluxJar("half"), full: fluxJar("full") }),
        { fps: 5, placement: "ground", open: true },
        "prop",
    ),
    structure(
        "flux-vault",
        "Flux Vault",
        3,
        [3, 2],
        () => vault(),
        { fps: 4, placement: "ground", sideFootprint: [3, 2] },
        "prop",
    ),
    structure(
        "ward-stone",
        "Ward Stone",
        2,
        [1, 1],
        () => ({ idle: wardStone(true), dark: wardStone(false) }),
        { fps: 3, placement: "ground", open: true },
        "prop",
    ),
    structure("cairn", "Great Cairn", 1, [3, 2], () => raised(cairn), {
        fps: 4,
        placement: "ground",
        open: true,
        lights: [{ x: 0, up: 51, radius: 46, color: FIRE, flicker: 0.6 }],
        sideLights: [{ x: 0, up: 55, radius: 46, color: FIRE, flicker: 0.6 }],
    }),
    structure("great-hall", "Great Hall", 2, [4, 3], () => raised(greatHall), {
        fps: 5,
        placement: "ground",
        lights: [
            { x: -18, up: 14, radius: 40, color: WINDOW },
            { x: 18, up: 14, radius: 40, color: WINDOW },
        ],
        sideLights: [
            { x: -9, up: 15, radius: 40, color: WINDOW },
            { x: 9, up: 15, radius: 40, color: WINDOW },
        ],
    }),
    structure(
        "totem",
        "Totem",
        1,
        [2, 1],
        idle(art.totem),
        {
            fps: 2,
            placement: "ground",
            open: true,
            lights: [{ x: 0, up: 28, radius: 26, color: FIRE, flicker: 0.3 }],
            sideLights: [{ x: -2, up: 34, radius: 26, color: FIRE, flicker: 0.3 }],
        },
        "prop",
    ),
    structure(
        "granary",
        "Granary",
        2,
        [3, 2],
        idle(art.granary),
        { fps: 1, door: 0, sideFootprint: [3, 2] },
        "building",
    ),
    structure("well", "Well", 2, [2, 1], idle(art.well), { fps: 1 }, "prop"),
    structure(
        "woodpile",
        "Woodpile",
        1,
        [2, 1],
        idle(art.woodpile),
        { fps: 1, placement: "ground", open: true },
        "prop",
    ),
    structure(
        "crop-plot",
        "Field",
        1,
        [4, 2],
        () => fields(),
        { fps: 3, placement: "ground", open: true },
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
        {
            fps: 1,
            placement: "street",
            lights: [{ x: -3, up: 16, radius: 32, color: WINDOW }],
            sideLights: [{ x: -5, up: 18, radius: 32, color: WINDOW }],
        },
        "prop",
    ),
    structure("signpost", "Signpost", 1, [1, 1], idle(art.signpost), { fps: 1, placement: "street" }, "prop"),
];
