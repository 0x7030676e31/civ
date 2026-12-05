import { describe, expect, test } from "bun:test";
import { SHADOW_KEY } from "../src/content/palette";
import { ANIMAL_SPRITES, UNIT_SPRITES } from "../src/content/sprites/creatures";
import { eyeIn } from "../src/render/beastEyes";
import { ROLES } from "../src/render/art/citizens";
import { SPECIES } from "../src/settlement/wildlife";
import type { KeyGrid } from "../src/render/pixels";
import { getAnimations } from "../src/render/sprites";

/** Whether solid pixels reach the top or sides, which means something has been cut off. */
function isCropped(grid: KeyGrid): boolean {
    return grid.pixels.some((key, index) => {
        const x = index % grid.width;
        const y = Math.floor(index / grid.width);

        return key !== 0 && key !== SHADOW_KEY.charCodeAt(0) && (x === 0 || x === grid.width - 1 || y === 0);
    });
}

describe("sprite frames", () => {
    test("every frame of a marked animal has an eye for its light to sit on", () => {
        const blind: string[] = [];

        for (const { id } of ANIMAL_SPRITES.filter(
            (sprite) => sprite.id in SPECIES && sprite.id !== "chicken",
        )) {
            for (const [name, frames] of Object.entries(getAnimations(id, "marked"))) {
                // Bodies have no light left in them.
                if (name !== "bones" && name !== "dead" && frames.some((grid) => !eyeIn(grid))) {
                    blind.push(`${id} ${name}`);
                }
            }
        }

        expect(blind).toEqual([]);
    });

    test("no animation of a person or animal is cut off by its canvas", () => {
        const cropped: string[] = [];
        const subjects = [
            ...ANIMAL_SPRITES.flatMap((sprite) =>
                [undefined, "marked"].map((variant) => ({
                    id: sprite.id,
                    variant: variant as string | undefined,
                })),
            ),
            ...UNIT_SPRITES.flatMap((sprite) =>
                Object.keys(ROLES).map((variant) => ({ id: sprite.id, variant })),
            ),
        ];

        for (const { id, variant } of subjects) {
            for (const [name, frames] of Object.entries(getAnimations(id, variant))) {
                if (frames.some(isCropped)) {
                    cropped.push(`${id} ${variant ?? ""} ${name}`);
                }
            }
        }

        expect(cropped).toEqual([]);
    });
});
