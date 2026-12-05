import { describe, expect, test } from "bun:test";
import { arrowPixels, OUTWARD } from "../src/render/arrow";
import { groundMesh } from "../src/render/ground";
import { TURNS } from "../src/settlement/settlement";
import { MAX_LIFT } from "../src/world/relief";
import { TILE } from "../src/world/worldgen";

describe("ground shading", () => {
    test("tiles over a mountain neither overlap nor fold over", () => {
        // A steep peak in the middle of the block.
        const lift = (tx: number, ty: number) => Math.max(0, MAX_LIFT - Math.hypot(tx - 8, ty - 8) * 24);
        const mesh = groundMesh({ tx: 0, ty: 0 }, 16, 16, lift);
        let hidden = 0;

        for (let column = 0; column <= 16; column++) {
            for (let row = 0; row < 16; row++) {
                expect(mesh.y(column, row)).toBeLessThanOrEqual(mesh.y(column, row + 1));
                hidden += mesh.hidden(column, row) ? 1 : 0;
            }
        }

        expect(hidden).toBeGreaterThan(0);
        expect(mesh.y(8, 8)).toBe(8 * TILE - MAX_LIFT);
        expect(mesh.y(0, 0)).toBe(0);
    });
});

describe("facing arrow", () => {
    test("points away from the building whichever way it turns", () => {
        for (const facing of TURNS) {
            const [outX, outY] = OUTWARD[facing];
            const along = arrowPixels(facing).map(([x, y]) => x * outX + y * outY);
            const tip = Math.max(...along);

            // One pixel makes the point; the far end is the blunt shaft.
            expect(along.filter((step) => step === tip)).toHaveLength(1);
            expect(along.filter((step) => step === Math.min(...along)).length).toBeGreaterThan(1);
        }
    });
});
