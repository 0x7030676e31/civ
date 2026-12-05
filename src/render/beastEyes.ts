import type { Creature } from "../settlement/wildlife";
import { getAnimations, getSpriteDef } from "./sprites";
import type { KeyGrid } from "./pixels";

/*
 * Marked animals are lit from their own eyes, so the light has to be found in
 * the very frame that is showing: every species carries its head differently,
 * and moves it as it walks.
 */

/** The frame a marked animal shows: striding while it moves, and otherwise utterly still. */
export function beastFrame({ species, walker, breed }: Creature): { animation: string; index: number } {
    if (!walker.moving) {
        return { animation: "idle", index: 0 };
    }

    const count = getAnimations(species, breed ?? "marked").walk!.length;

    return { animation: "walk", index: Math.floor(walker.gait * getSpriteDef(species).fps) % count };
}

const found = new WeakMap<KeyGrid, { x: number; y: number } | null>();

/** The middle of the glowing eye in a frame, in the frame's own pixels. */
export function eyeIn(grid: KeyGrid): { x: number; y: number } | null {
    let eye = found.get(grid);

    if (eye === undefined) {
        const glowing = [...grid.pixels.keys()].filter((index) => grid.pixels[index] === "M".charCodeAt(0));
        const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

        eye = glowing.length
            ? {
                  x: mean(glowing.map((index) => index % grid.width)) + 0.5,
                  y: mean(glowing.map((index) => Math.floor(index / grid.width))) + 0.5,
              }
            : null;
        found.set(grid, eye);
    }

    return eye;
}

/** Where a marked animal's eye is on screen, in world pixels, on ground raised by `lift`. */
export function eyeOf(beast: Creature, lift: (x: number, y: number) => number) {
    const { walker, species, breed } = beast;
    const { animation, index } = beastFrame(beast);
    const grid = getAnimations(species, breed ?? "marked")[animation]![index]!;
    const eye = eyeIn(grid);

    if (!eye) {
        return null;
    }

    // Matches how sprites are placed: centred, with the foot three pixels below the walker.
    const footY = walker.y + 3;
    const left = Math.round(walker.x - grid.width / 2);
    const top = Math.round(footY - lift(walker.x, footY) - grid.height + 3);

    return { x: walker.flipX ? left + grid.width - eye.x : left + eye.x, y: top + eye.y };
}
