import type { KeyGrid } from "../pixels";
import { drum, flame, frontWall, TIMBER } from "./buildings";
import { Painter } from "./painter";

/*
 * The things with no doorway, as they stand once turned. Side on they cover a
 * narrow plot reaching back, with their front to the west; whatever looks the
 * same from behind has no picture of its own for that.
 */

export function campfireSide(): KeyGrid[] {
    return Array.from({ length: 6 }, (_, frame) => {
        const painter = new Painter(18, 38, 3);
        const phase = (frame / 6) * Math.PI * 2;
        const ring = Array.from({ length: 12 }, (_, stone) => (stone / 12) * Math.PI * 2);
        const lay = (angle: number) =>
            painter.ball(9 + Math.cos(angle) * 6.5, 26 + Math.sin(angle) * 8, 2.3, 1.8, ["g", "G", "w"]);

        ring.filter((angle) => Math.sin(angle) < 0).forEach(lay);
        painter.line(5, 21, 13, 31, "B", 3);
        painter.line(13, 21, 5, 31, "n", 3);
        flame(painter, 9, 25, 4.5, phase);
        flame(painter, 8, 21, 2.5, phase + 2);
        flame(painter, 10, 30, 2.5, phase + 4);
        ring.filter((angle) => Math.sin(angle) >= 0).forEach(lay);
        painter.outline("k");
        painter.set(7 + Math.sin(phase) * 3, 12 - (frame % 3) * 2, "Y");
        painter.set(13 - Math.cos(phase) * 2, 14 - ((frame + 1) % 4), "E");
        painter.shadow(10, 30, 9, 7);

        return painter.grid;
    });
}

/** The carved post side on, or from behind where no face is to be seen. */
export function totemTurned(view: "n" | "w"): KeyGrid[] {
    return Array.from({ length: 4 }, (_, frame) => {
        const side = view === "w";
        const width = side ? 18 : 32;
        const middle = width / 2;
        const half = side ? 3 : 4;
        const painter = new Painter(width, side ? 52 : 44, 3);
        const down = side ? 2 : 0;
        const stones: (readonly [number, number])[] = side
            ? [
                  [4, 41],
                  [7, 43],
                  [11, 43],
                  [14, 41],
              ]
            : [
                  [8, 39],
                  [13, 41],
                  [19, 41],
                  [24, 39],
              ];

        painter.rect(middle - half, 8 + down, half * 2, 31, "B");
        painter.rect(middle - half, 8 + down, side ? 2 : 3, 31, "n");

        if (!side) {
            painter.polygon(
                [
                    [12, 14],
                    [3, 9],
                    [4, 16],
                    [12, 19],
                ],
                "r",
            );
            painter.polygon(
                [
                    [20, 14],
                    [29, 9],
                    [28, 16],
                    [20, 19],
                ],
                "R",
            );
        }

        painter.rect(middle - half - 1, 6 + down, half * 2 + 2, 4, "N");
        painter.rect(middle - half + 1, 3 + down, half * 2 - 2, 3, "n");

        for (const [top, key] of [
            [12, "c"],
            [22, "E"],
            [31, "c"],
        ] as const) {
            const y = top + down;

            painter.rect(middle - half, y, half * 2, 7, "N");

            if (side) {
                // In profile: a brow, a jutting nose and the corner of the mouth.
                painter.rect(middle - half - 1, y, 2, 1, "n");
                painter.rect(middle - half - 2, y + 2, 2, 3, "N");
                painter.set(middle - half + 1, y + 2, "k");
                painter.set(middle - half + 1, y + 1, key);
                painter.rect(middle - half, y + 5, 3, 1, "b");
            } else {
                painter.line(middle - 3, y + 1, middle, y + 4, "n");
                painter.line(middle + 3, y + 1, middle, y + 4, "n");
            }

            painter.rect(middle - half, y + 6, half * 2, 1, "b");
        }

        if (side) {
            painter.set(middle - half + 1, 15, frame < 2 ? "Y" : "E");
            // The near wing, seen end on.
            painter.polygon(
                [
                    [middle, 11],
                    [middle + 5, 13],
                    [middle + 4, 22],
                    [middle, 21],
                ],
                "R",
            );
            painter.rect(middle, 12, 1, 9, "r");
        }

        for (const [x, y] of stones) {
            painter.ball(x, y, 3, 2.2, ["g", "G", "w"]);
        }

        painter.outline("k");
        painter.shadow(middle + 2, side ? 42 : 40, side ? 9 : 13, 3);

        return painter.grid;
    });
}

export function wellSide(): KeyGrid[] {
    const painter = new Painter(18, 48, 4);

    // The far post, then the shaft, then the near one with the winch handle on it.
    painter.rect(8, 12, 2, 20, "b");
    drum(painter, 9, 36, 7, 6, ["g", "G", "w"]);
    painter.ellipse(9, 30, 7.5, 5, "w");
    painter.ellipse(9, 30, 5, 3.2, "o");
    painter.rect(8, 17, 2, 18, "B");
    painter.rect(8, 17, 1, 18, "n");
    painter.rect(3, 22, 6, 1, "b");
    painter.rect(3, 22, 1, 4, "b");
    // The roof, seen along its slope: thatch of tiles tapering up to the ridge.
    painter.polygon(
        [
            [-1, 18],
            [2, 8],
            [16, 8],
            [19, 18],
        ],
        "R",
    );
    painter.rect(2, 7, 14, 2, "t");

    for (const y of [12, 15]) {
        painter.rect(1, y, 16, 1, "r");
    }

    painter.rect(-1, 18, 20, 1, "r");
    painter.rect(0, 19, 18, 1, "b");
    // The bucket, set down before it.
    painter.rect(10, 41, 6, 5, "n");
    painter.rect(10, 41, 6, 1, "u");
    painter.rect(10, 44, 6, 1, "b");
    painter.outline("k");
    painter.shadow(11, 40, 9, 6);

    return [painter.grid];
}

/** Logs seen along their length, stacked in two ranks, one behind the other. */
export function woodpileSide(): KeyGrid[] {
    const painter = new Painter(18, 38, 3);

    for (const foot of [24, 34]) {
        for (const [left, bottom, length] of [
            [1, foot, 15],
            [2, foot - 5, 14],
            [3, foot - 10, 12],
        ] as const) {
            painter.rect(left + 2, bottom - 5, length, 5, "B");
            painter.rect(left + 2, bottom - 5, length, 1, "N");
            painter.rect(left + 2, bottom - 4, length, 1, "n");
            painter.rect(left + 2, bottom - 1, length, 1, "b");
            painter.ellipse(left + 2.5, bottom - 2.5, 2.4, 3, "n");
            painter.ellipse(left + 2.5, bottom - 2.5, 1.4, 1.9, "N");
        }
    }

    painter.outline("k");
    painter.shadow(11, 34, 9, 3);

    return [painter.grid];
}

const WARES = ["R", "E", "V", "u", "R"] as const;

export function marketStallSide(): KeyGrid[] {
    const painter = new Painter(18, 44, 3);

    // The posts at the back of the stall, and the boards between them.
    painter.rect(14, 14, 2, 26, "b");
    painter.rect(11, 20, 3, 18, "B");
    // The counter runs back along the western side, its goods in a row upon it.
    painter.rect(1, 18, 10, 17, "s");
    painter.rect(10, 18, 1, 17, "n");
    frontWall(painter, 1, 41, 10, 6, TIMBER, 4);

    WARES.slice(0, 4).forEach((key, index) =>
        painter.ball(4.5, 21.5 + index * 3.8, 2.4, 2.1, [key, key, "c"]),
    );

    painter.rect(1, 12, 1, 29, "B");

    // The awning slopes down from the back, its scalloped edge just over the counter.
    for (let y = 0; y < 20; y++) {
        const red = Math.floor(y / 4) % 2 === 0;
        const dip = y % 4 === 0 || y % 4 === 3 ? 0 : 1;
        const top = 3 + y;

        painter.rect(8 - dip, top + 2, 4 + dip, 1, red ? "R" : "c");
        painter.rect(12, top + 1, 3, 1, red ? "R" : "c");
        painter.rect(15, top, 3, 1, red ? "r" : "s");
        painter.rect(8 - dip, top + 2, 1, 1, red ? "r" : "s");
    }

    painter.rect(8, 25, 4, 1, "r");
    painter.outline("k");
    painter.shadow(11, 40, 9, 3);

    return [painter.grid];
}

/** The stall from behind: boards closing it off, and the stock waiting. */
export function marketStallBack(): KeyGrid[] {
    const painter = new Painter(32, 34, 3);

    painter.rect(4, 9, 1, 20, "b");
    painter.rect(27, 9, 1, 20, "b");
    frontWall(painter, 4, 30, 24, 15, TIMBER, 4);
    painter.rect(21, 25, 7, 6, "N");
    painter.rect(21, 25, 7, 1, "s");
    painter.rect(21, 28, 7, 1, "B");
    painter.ball(9, 28, 3.4, 3.4, ["n", "N", "s"]);
    painter.rect(8, 23, 2, 2, "N");

    for (let x = 0; x < 28; x++) {
        const red = Math.floor(x / 4) % 2 === 0;

        painter.rect(2 + x, 3, 1, 12, red ? "R" : "c");
        painter.rect(2 + x, 3, 1, 2, red ? "r" : "s");
        painter.rect(2 + x, 15, 1, 1, red ? "r" : "s");
    }

    painter.outline("k");
    painter.shadow(18, 31, 15, 2.5);

    return [painter.grid];
}

/** A signpost turned: one arm now points towards us and the other away. */
export function signpostSide(): KeyGrid[] {
    const painter = new Painter(16, 28, 3);

    // The far arm, its tip rising behind the post.
    painter.rect(8, 13, 5, 5, "n");
    painter.polygon(
        [
            [8, 13],
            [10.5, 9],
            [13, 13],
        ],
        "n",
    );
    painter.rect(7, 8, 2, 19, "B");
    // The near arm, its tip hanging before the post.
    painter.rect(3, 6, 6, 6, "N");
    painter.polygon(
        [
            [3, 12],
            [6, 16],
            [9, 12],
        ],
        "N",
    );
    painter.rect(4, 8, 4, 1, "B");
    painter.rect(4, 10, 4, 1, "B");
    painter.outline("k");
    painter.shadow(9, 26, 5, 1.5);

    return [painter.grid];
}
