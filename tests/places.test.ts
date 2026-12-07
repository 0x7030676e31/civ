import { describe, expect, test } from "bun:test";
import { SHADOW_KEY } from "../src/content/palette";
import { LOOKS, paintedPlace, placeGrid } from "../src/render/art/places";
import { SITES, type SiteKind } from "../src/settlement/sites";

describe("old places", () => {
    test("every kind has a picture in every country, the size the painted one had, with nothing cut off", () => {
        const wrong: string[] = [];

        for (const kind of Object.keys(SITES) as SiteKind[]) {
            for (const look of LOOKS) {
                const grid = placeGrid(kind, look);
                const painted = paintedPlace(kind, look);
                const cut = grid.pixels.some((key, index) => {
                    const x = index % grid.width;
                    const y = Math.floor(index / grid.width);
                    const solid = key !== 0 && key !== SHADOW_KEY.charCodeAt(0);

                    return solid && (x === 0 || x === grid.width - 1 || y === 0);
                });

                if (grid.width !== painted.width || grid.height !== painted.height || cut) {
                    wrong.push(`${kind} ${look}`);
                }
            }
        }

        expect(wrong).toEqual([]);
    });
});
