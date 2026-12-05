/**
 * Exports the generated assets as files:
 *   public/assets/sprites/<id>.png  every animation of a sprite, one row each (1x)
 *   public/assets/nature-<season>.png
 *   public/assets/sfx/<id>.wav
 *   public/favicon.png
 * Pass a directory as the first argument to also write enlarged preview sheets there.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { renderSfx, encodeWav } from "../src/audio/synth";
import { SEASONS } from "../src/content/palette";
import { SFX } from "../src/content/sfx";
import { campfire } from "../src/render/art/buildings";
import { paintPlant, type PlantKind } from "../src/render/art/vegetation";
import { blit, buildLookup, createGrid, gridToRgba, packRow, type KeyGrid } from "../src/render/pixels";
import { getAnimations, SPRITE_DEFS } from "../src/render/sprites";
import { encodePng } from "./png";

const previewDir = process.argv[2];
const publicDir = join(import.meta.dir, "..", "public");
const assetDir = join(publicDir, "assets");

mkdirSync(join(assetDir, "sprites"), { recursive: true });
mkdirSync(join(assetDir, "sfx"), { recursive: true });

if (previewDir) {
    mkdirSync(previewDir, { recursive: true });
}

function save(path: string, grid: KeyGrid, scale = 1) {
    writeFileSync(path, encodePng(gridToRgba(grid, buildLookup()), grid.width, grid.height, scale));
}

/** Stacks rows vertically with a gap between them. */
function stack(rows: KeyGrid[], gap = 3): KeyGrid {
    const width = Math.max(...rows.map((row) => row.width));
    const height = rows.reduce((total, row) => total + row.height + gap, -gap);
    const sheet = createGrid(width, height);

    let y = 0;

    for (const row of rows) {
        blit(sheet, row, 0, y);
        y += row.height + gap;
    }

    return sheet;
}

const previews: Record<string, KeyGrid[]> = {};

for (const definition of SPRITE_DEFS) {
    const rows = Object.values(getAnimations(definition.id)).map((frames) => packRow(frames, 2));

    save(join(assetDir, "sprites", `${definition.id}.png`), stack(rows));
    (previews[definition.kind] ??= []).push(...rows);
}

const PLANTS: PlantKind[] = [
    "oak",
    "pine",
    "palm",
    "jungle",
    "cactus",
    "bush",
    "rock",
    "reeds",
    "flowers",
    "tuft",
];

for (const season of SEASONS) {
    const rows = PLANTS.map((kind) => {
        const grids = [0, 1, 2, 3, 4, 5].map((variant) => {
            const { grid, remap } = paintPlant(kind, variant, season);
            const rgbaSafe = createGrid(grid.width, grid.height);

            // Bake the seasonal recolour into the keys, so the sheet keeps it.
            grid.pixels.forEach((code, index) => {
                const key = String.fromCharCode(code) as keyof NonNullable<typeof remap>;

                rgbaSafe.pixels[index] = remap?.[key]?.charCodeAt(0) ?? code;
            });

            return rgbaSafe;
        });

        return packRow(grids, 2);
    });

    save(join(assetDir, `nature-${season}.png`), stack(rows));
}

// The tab icon stays the plain little fire: it still reads when very small.
save(join(publicDir, "favicon.png"), campfire()[0]!, 2);

if (previewDir) {
    for (const [kind, rows] of Object.entries(previews)) {
        save(join(previewDir, `sheet-${kind}.png`), stack(rows), 4);
    }
}

// Sound effects to WAV, with a quick sanity report.
for (const definition of SFX) {
    const samples = renderSfx(definition);
    const broken = samples.some((sample) => !Number.isFinite(sample));

    writeFileSync(join(assetDir, "sfx", `${definition.id}.wav`), encodeWav(samples));

    if (broken) {
        console.error(`sfx ${definition.id} produced invalid samples`);
    }
}

console.log(`exported ${SPRITE_DEFS.length} sprites and ${SFX.length} sound effects to ${assetDir}`);
