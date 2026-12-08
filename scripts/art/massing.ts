/**
 * Writes a rough massing guide for every structure in every way it can face: the painted body alone, with
 * no yard about it, large on a plain background. Also what the rules know of each: footprint and door.
 * Usage: bun scripts/art/massing.ts <folder>
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SHADOW_KEY } from "../../src/content/palette";
import { BUILDING_SPRITES, PROP_SPRITES } from "../../src/content/sprites/buildings";
import { fields, TURNED, vault, raised } from "../../src/content/sprites/turned";
import * as art from "../../src/render/art/buildings";
import { cookPot, hearth, logSeat } from "../../src/render/art/hearth";
import { fluxJar, wardStone } from "../../src/render/art/flux";
import { cairn, greatHall } from "../../src/render/art/wonders";
import { buildLookup, gridToRgba, type KeyGrid } from "../../src/render/pixels";
import { encodePng } from "../png";

const folder = process.argv[2]!;
const PICTURE = 768;
const BACKGROUND = [230, 230, 230, 255];

mkdirSync(folder, { recursive: true });

const first = (frames: KeyGrid[]) => frames[0]!;

/** The front of each building, painted without its yard. */
const FRONTS: Record<string, () => KeyGrid> = {
    storehouse: () => first(art.storehouse()),
    "hide-tent": () => first(art.hideTent()),
    "round-hut": () => first(art.roundHut()),
    cottage: () => first(art.cottage()),
    smithy: () => first(art.smithy()),
    shrine: () => first(art.shrine()),
    temple: () => first(art.temple()),
    "flux-altar": () => first(art.fluxAltar()),
    windmill: () => first(art.windmill()),
    workshop: () => first(art.workshop()),
    granary: () => first(art.granary()),
    campfire: () => first(hearth()),
    "log-seat": () => first(logSeat("s")),
    "cook-pot": () => first(cookPot()),
    "flux-jar": () => first(fluxJar("half")),
    "flux-vault": () => first(vault("s").idle!),
    "ward-stone": () => first(wardStone(true)),
    cairn: () => first(raised(cairn).idle!),
    "great-hall": () => first(raised(greatHall).idle!),
    totem: () => first(art.totem()),
    well: () => first(art.well()),
    woodpile: () => first(art.woodpile()),
    "crop-plot": () => first(fields().idle!),
    lantern: () => first(art.lantern()),
    "market-stall": () => first(art.marketStall()),
    signpost: () => first(art.signpost()),
};

/** Those with a way in, which are also seen from behind and from the side. */
function turnedBuilding(id: string, facing: "n" | "w"): KeyGrid {
    const front = () => [FRONTS[id]!()];

    if (facing === "n") {
        return first(art.fromBehind(front));
    }

    if (id === "round-hut" || id === "windmill" || id === "flux-altar") {
        return first(art.fromAside(front));
    }

    if (id === "workshop") {
        return first(art.workshopSide());
    }

    if (id === "shrine") {
        return first(art.shrineSide());
    }

    return first(art.sideOn(id));
}

function box(grid: KeyGrid): [number, number, number, number] {
    let [left, top, right, bottom] = [grid.width, grid.height, 0, 0];

    grid.pixels.forEach((key, index) => {
        if (key === 0 || key === SHADOW_KEY.charCodeAt(0)) {
            return;
        }

        const x = index % grid.width;
        const y = Math.floor(index / grid.width);

        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x + 1);
        bottom = Math.max(bottom, y + 1);
    });

    return [left, top, right, bottom];
}

function write(name: string, grid: KeyGrid) {
    const rgba = gridToRgba(grid, buildLookup());
    const scale = Math.floor(PICTURE / (Math.max(grid.width, grid.height) + 6));
    const large = new Uint8ClampedArray(PICTURE * PICTURE * 4);
    const left = Math.floor((PICTURE - grid.width * scale) / 2);
    const top = Math.floor((PICTURE - grid.height * scale) / 2);

    for (let y = 0; y < PICTURE; y++) {
        for (let x = 0; x < PICTURE; x++) {
            const sx = Math.floor((x - left) / scale);
            const sy = Math.floor((y - top) / scale);
            const inside = sx >= 0 && sy >= 0 && sx < grid.width && sy < grid.height;
            const from = (sy * grid.width + sx) * 4;

            large.set(
                inside && rgba[from + 3] === 255 ? rgba.subarray(from, from + 4) : BACKGROUND,
                (y * PICTURE + x) * 4,
            );
        }
    }

    writeFileSync(join(folder, `${name}.png`), encodePng(large, PICTURE, PICTURE));
}

const structures = [...BUILDING_SPRITES, ...PROP_SPRITES].map((def) => {
    const views: Record<string, KeyGrid> = { s: FRONTS[def.id]!() };

    if (def.door !== undefined) {
        views.n = turnedBuilding(def.id, "n");
        views.w = turnedBuilding(def.id, "w");
    } else {
        for (const facing of ["n", "w"] as const) {
            const turned = TURNED[def.id]?.[facing];

            if (turned) {
                views[facing] = first(Object.values(turned())[Object.keys(turned()).indexOf("idle")] ?? []);
            }
        }
    }

    for (const [view, grid] of Object.entries(views)) {
        write(`${def.id}_${view}`, grid);
    }

    return {
        id: def.id,
        footprint: def.footprint!,
        sideFootprint: def.sideFootprint ?? [def.footprint![1], def.footprint![0]],
        door: def.door ?? null,
        views: Object.fromEntries(
            Object.entries(views).map(([view, grid]) => {
                const [left, top, right, bottom] = box(grid);

                return [view, { width: right - left, height: bottom - top }];
            }),
        ),
    };
});

writeFileSync(join(folder, "structures.json"), JSON.stringify(structures, null, 4));
console.log(
    `${structures.length} structures, ${structures.reduce((n, s) => n + Object.keys(s.views).length, 0)} views`,
);
