/**
 * Writes what the image model is to redraw: for each item a large sketch on a plain background, the painted
 * sprite at its own size, and where in its canvas the painted thing stands.
 * Usage: bun scripts/art/batch.ts <folder>
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SHADOW_KEY } from "../../src/content/palette";
import { paintPlant, type PlantKind } from "../../src/render/art/vegetation";
import { buildLookup, gridToRgba, type KeyGrid, type Remap } from "../../src/render/pixels";
import { getAnimations } from "../../src/render/sprites";
import { encodePng } from "../png";

const folder = process.argv[2]!;
const BACKGROUND = [230, 230, 230, 255];
/** The side of the picture the model is given. */
const PICTURE = 768;

mkdirSync(join(folder, "sketch"), { recursive: true });
mkdirSync(join(folder, "painted"), { recursive: true });

interface Item {
    name: string;
    group: "building" | "prop" | "plant" | "facing" | "strip";
    /** Canvas of the painted sprite, and the box its solid pixels cover. */
    width: number;
    height: number;
    box: [number, number, number, number];
    /** Size of the picture handed to the model, and sprite pixels to picture pixels. */
    picture: [number, number];
    scale: number;
    /** For a strip of frames: how many across and down. */
    cells?: [number, number];
}

const items: Item[] = [];

function solidBox(grid: KeyGrid): [number, number, number, number] {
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

/** Lays grids in cells on one canvas and writes the sketch and the painted picture. */
function add(name: string, group: Item["group"], frames: KeyGrid[], across = 1, remap?: Remap) {
    const { width, height } = frames[0]!;
    const down = Math.ceil(frames.length / across);
    const sheet = new Uint8ClampedArray(width * across * height * down * 4);
    const lookup = buildLookup(remap);

    frames.forEach((frame, index) => {
        const rgba = gridToRgba(frame, lookup);

        for (let y = 0; y < height; y++) {
            const to =
                ((Math.floor(index / across) * height + y) * width * across + (index % across) * width) * 4;

            sheet.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), to);
        }
    });

    const [sheetWidth, sheetHeight] = [width * across, height * down];
    const scale = Math.floor(
        frames.length > 1
            ? 1280 / Math.max(sheetWidth, sheetHeight)
            : PICTURE / (Math.max(width, height) + 4),
    );
    // The model wants sides that are multiples of sixteen.
    const side = (size: number) => Math.ceil((size * scale) / 16) * 16;
    const picture: [number, number] =
        frames.length > 1 ? [side(sheetWidth), side(sheetHeight)] : [PICTURE, PICTURE];
    const large = new Uint8ClampedArray(picture[0] * picture[1] * 4);
    const left = Math.floor((picture[0] - sheetWidth * scale) / 2);
    const top = Math.floor((picture[1] - sheetHeight * scale) / 2);

    for (let y = 0; y < picture[1]; y++) {
        for (let x = 0; x < picture[0]; x++) {
            const sx = Math.floor((x - left) / scale);
            const sy = Math.floor((y - top) / scale);
            const inside = sx >= 0 && sy >= 0 && sx < sheetWidth && sy < sheetHeight;
            const from = (sy * sheetWidth + sx) * 4;

            // Soft shadows are left out: the finished sprite gets its own.
            large.set(
                inside && sheet[from + 3] === 255 ? sheet.subarray(from, from + 4) : BACKGROUND,
                (y * picture[0] + x) * 4,
            );
        }
    }

    writeFileSync(join(folder, "sketch", `${name}.png`), encodePng(large, picture[0], picture[1]));
    writeFileSync(join(folder, "painted", `${name}.png`), encodePng(sheet, sheetWidth, sheetHeight));
    items.push({
        name,
        group,
        width,
        height,
        box: solidBox(frames[0]!),
        picture,
        scale,
        ...(frames.length > 1 ? { cells: [across, down] as [number, number] } : {}),
    });
}

const BUILDINGS = [
    "campfire",
    "hide-tent",
    "round-hut",
    "cottage",
    "storehouse",
    "granary",
    "smithy",
    "workshop",
    "windmill",
    "shrine",
    "temple",
    "flux-altar",
    "cairn",
    "great-hall",
];
const PROPS = [
    "well",
    "woodpile",
    "market-stall",
    "totem",
    "crop-plot",
    "log-seat",
    "cook-pot",
    "lantern",
    "signpost",
    "flux-jar",
    "flux-vault",
    "ward-stone",
];

for (const [group, ids] of [
    ["building", BUILDINGS],
    ["prop", PROPS],
] as const) {
    for (const id of ids) {
        add(id, group, [getAnimations(id).idle![0]!]);
    }
}

for (const id of ["cottage", "smithy"]) {
    for (const facing of ["n", "w"]) {
        add(`${id}-${facing}`, "facing", [getAnimations(id, facing).idle![0]!]);
    }
}

for (const kind of ["oak", "pine", "palm", "cactus", "bush", "rock"] as PlantKind[]) {
    const { grid, remap } = paintPlant(kind, 0, "summer");

    add(kind, "plant", [grid], 1, remap);
}

add("villager-walk", "strip", getAnimations("citizen", "forager")["walk-side"]!, 6);
add("deer-walk", "strip", getAnimations("deer").walk!, 4);

writeFileSync(join(folder, "items.json"), JSON.stringify(items, null, 4));
console.log(`${items.length} items`);
