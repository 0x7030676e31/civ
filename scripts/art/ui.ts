// Pictures the interface shows, from the web game: its small icons, and a picture of everything that can be
// built, which stands in until each is redrawn. One sheet of each, a row of equal cells, in the orders the
// Rust game lists them.
// Usage: bun scripts/art/ui.ts
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { BUILDING_RULES, FLOORS, ROADS } from "../../src/game/resources";
import { buildLookup, gridToRgba } from "../../src/render/pixels";
import { getSpriteDef } from "../../src/render/sprites";
import { encodePng } from "../png";

const OUT = join(import.meta.dirname, "../../assets/ui");
/** In the order of `Icon` in the Rust game. */
const ICONS = [
    "icon-build",
    "icon-people",
    "icon-stores",
    "icon-research",
    "icon-chaos",
    "icon-menu",
    "icon-food",
    "icon-wood",
    "icon-stone",
    "icon-knowledge",
    "icon-explore",
    "icon-flux",
    "icon-lock",
    "era-1",
    "era-2",
    "era-3",
    "cat-paths",
    "cat-floors",
    "cat-homes",
    "cat-food",
    "cat-craft",
    "cat-order",
    "cat-decor",
    "tool-fell",
    "tool-remove",
];

function sheet(name: string, ids: string[], cell: { width: number; height: number }) {
    const width = cell.width * ids.length;
    const out = new Uint8Array(width * cell.height * 4);

    ids.forEach((id, index) => {
        const animations = getSpriteDef(id).build();
        const grid = (animations.idle ?? Object.values(animations)[0]!)[0]!;
        const rgba = gridToRgba(grid, buildLookup());

        if (grid.width > cell.width || grid.height > cell.height) {
            throw new Error(`${id} (${grid.width}×${grid.height}) does not fit its cell`);
        }

        for (let y = 0; y < grid.height; y++) {
            const line = rgba.subarray(y * grid.width * 4, (y + 1) * grid.width * 4);

            out.set(line, (y * width + index * cell.width) * 4);
        }
    });

    writeFileSync(join(OUT, name), encodePng(out, width, cell.height));
    console.log(`${name}: ${ids.length} pictures`);
}

sheet("icons.png", ICONS, { width: 12, height: 12 });
// In the order of `BuildingKind`, which is the order of the web game's rule table.
sheet("buildings.png", Object.keys(BUILDING_RULES), { width: 96, height: 96 });
// Roads by grade, then floors by grade, as `Surface::ALL` lists them.
sheet("surfaces.png", [...ROADS, ...FLOORS].map(({ id }) => id), { width: 28, height: 24 });
