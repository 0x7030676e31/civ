import type { Facing4 } from "../settlement/settlement";

/** An arrow pointing down the screen, a mark to a pixel. */
const SOUTH = [
    "...###...",
    "...###...",
    "...###...",
    "#########",
    ".#######.",
    "..#####..",
    "...###...",
    "....#....",
];

/** The step that leads away from a building facing each way. */
export const OUTWARD: Record<Facing4, [number, number]> = {
    s: [0, 1],
    n: [0, -1],
    w: [-1, 0],
    e: [1, 0],
};

/** The pixels of the arrow pointing one way, measured from its middle. */
export function arrowPixels(facing: Facing4): [number, number][] {
    const [outX, outY] = OUTWARD[facing];
    const long = SOUTH.length;
    const wide = SOUTH[0]!.length;

    return SOUTH.flatMap((line, row) =>
        [...line].flatMap((mark, column): [number, number][] => {
            if (mark !== "#") {
                return [];
            }

            const across = column - (wide - 1) / 2;
            const along = row - Math.floor(long / 2);

            return [outX ? [along * outX, across] : [across, along * outY]];
        }),
    );
}
