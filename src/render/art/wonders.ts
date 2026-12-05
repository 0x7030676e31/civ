import type { SiteKind } from "../../settlement/sites";
import { createRng } from "../../core/rng";
import type { KeyGrid } from "../pixels";
import { Painter } from "./painter";

/*
 * The great works that close an age, drawn stage by stage, and the old places
 * that lie out in the wild.
 */

/** A pile of dressed stones that grows with each stage, topped at last by a burning capstone. */
export function cairn(done: number): KeyGrid[] {
    return Array.from({ length: done === 3 ? 4 : 1 }, (_, frame) => {
        const painter = new Painter(48, 60, 4);
        const rng = createRng(11);
        const rows = [2, 4, 6, 7][done]!;

        for (let row = 0; row < rows; row++) {
            const across = 7 - row;
            const y = 53 - row * 5.5;

            for (let i = 0; i < across; i++) {
                const x = 24 + (i - (across - 1) / 2) * 6.4 + rng.range(-1, 1);

                painter.ball(x, y + rng.range(-1, 1), 4.2, 3.4, ["g", "G", "G", "w"]);
            }
        }

        if (done === 3) {
            painter.rect(21, 8, 6, 11, "G");
            painter.rect(21, 8, 2, 11, "w");
            painter.set(24, 12, frame % 2 ? "E" : "Y");
            painter.set(23, 14, "E");
            painter.set(25, 14, "E");
            painter.ellipse(24, 6 - (frame % 2), 3, 2.5, "e");
            painter.ellipse(24, 5 - (frame % 2), 1.6, 1.8, "Y");
        }

        painter.outline("k");

        // Stones still waiting to be raised lie about it.
        for (let i = 0; i < 3 - done; i++) {
            painter.ball(5 + i * 17, 56, 3.5, 2.5, ["g", "G", "w"]);
        }

        painter.shadow(26, 56, 23, 3.5);

        return painter.grid;
    });
}

/** A long hall: footings, then walls, then rafters, and at last a great roof with banners. */
export function greatHall(done: number): KeyGrid[] {
    return Array.from({ length: done === 3 ? 4 : 1 }, (_, frame) => {
        const painter = new Painter(64, 78, 4);

        painter.rect(3, 68, 58, 6, "G");
        painter.rect(3, 68, 58, 2, "w");

        for (let x = 8; x < 60; x += 10) {
            painter.rect(x, 69, 1, 5, "g");
        }

        const wall = [0, 10, 20, 20][done]!;

        if (wall) {
            painter.rect(6, 68 - wall, 52, wall, "n");

            for (let x = 6; x < 58; x += 4) {
                painter.rect(x, 68 - wall, 1, wall, "B");
            }
        }

        for (const x of [5, 18, 44, 57]) {
            painter.rect(x, 68 - Math.max(4, wall + 2), 3, Math.max(4, wall + 2), "b");
        }

        if (done === 2) {
            for (const x of [10, 22, 34, 46]) {
                painter.line(x, 48, x + 8, 30, "B", 2);
                painter.line(x + 16, 48, x + 8, 30, "B", 2);
            }
        }

        if (done === 3) {
            // A deep roof with gilded horns at either end of its ridge.
            painter.polygon(
                [
                    [1, 49],
                    [9, 14],
                    [55, 14],
                    [63, 49],
                ],
                "R",
            );

            for (let y = 18; y < 49; y += 5) {
                painter.rect(2 + (49 - y) * 0.22, y, 60 - (49 - y) * 0.44, 1, "r");
            }

            painter.rect(9, 12, 46, 3, "s");

            for (const [x, lean] of [
                [9, -1],
                [53, 1],
            ] as const) {
                painter.line(x, 13, x + lean * 6, 3, "Y", 2);
            }

            painter.rect(26, 52, 12, 16, "b");
            painter.rect(28, 54, 8, 14, "n");
            painter.ellipse(32, 54, 5, 3, "n");

            for (const x of [12, 46]) {
                painter.rect(x, 52, 6, 7, "E");
                painter.rect(x, 52, 6, 2, "Y");
            }

            for (const x of [21, 40]) {
                painter.rect(x, 49, 4, 11 + (frame % 2), "u");
                painter.rect(x + 1, 52, 2, 3, "Y");
            }
        }

        painter.outline("k");
        painter.shadow(34, 74, 33, 3);

        return painter.grid;
    });
}

/** What stands at each kind of old place. */
export function siteGrid(kind: SiteKind): KeyGrid {
    const painter = new Painter(48, 40, 4);

    if (kind === "ruin") {
        for (const [x, height] of [
            [8, 24],
            [18, 12],
            [30, 20],
            [39, 8],
        ] as const) {
            painter.rect(x, 34 - height, 6, height, "w");
            painter.rect(x + 4, 34 - height, 2, height, "G");
            painter.rect(x - 1, 34 - height - 2, 8, 2, "c");
            painter.set(x + 1, 38 - height, "G");
        }

        painter.rect(6, 8, 16, 4, "c");
        painter.ball(26, 34, 5, 3, ["g", "G", "w"]);
        painter.ball(14, 36, 4, 2.5, ["g", "G", "w"]);
        painter.ball(37, 35, 3, 3, ["F", "v", "V"]);
    } else if (kind === "barrow") {
        painter.ball(24, 30, 20, 12, ["f", "F", "v", "V"]);
        painter.rect(17, 24, 14, 12, "G");
        painter.rect(19, 27, 10, 9, "k");
        painter.rect(15, 21, 18, 4, "w");
        painter.set(23, 30, "M");
        painter.set(25, 30, "M");
    } else if (kind === "camp") {
        painter.polygon(
            [
                [6, 34],
                [20, 16],
                [27, 34],
            ],
            "s",
        );
        painter.polygon(
            [
                [20, 16],
                [31, 29],
                [27, 34],
            ],
            "N",
        );
        painter.line(20, 16, 18, 9, "B");
        painter.rect(32, 28, 9, 7, "n");
        painter.rect(32, 30, 9, 1, "B");
        painter.ball(14, 36, 4, 2, ["k", "K", "g"]);
        painter.line(34, 24, 44, 33, "B", 2);
    } else if (kind === "stones") {
        for (const [x, y, height] of [
            [8, 24, 8],
            [19, 18, 10],
            [32, 19, 9],
            [40, 27, 8],
            [26, 33, 11],
            [13, 33, 7],
        ] as const) {
            painter.ball(x, y, 3.2, height, ["g", "G", "w"]);
            painter.set(x, y - 2, "U");
            painter.set(x, y + 1, "i");
        }
    } else {
        for (let i = 0; i < 6; i++) {
            const x = 7 + i * 7;
            const y = 29 + (i % 2) * 4;

            painter.ball(x, y - 6, 5, 6, ["F", "v", "V", "y"]);
            painter.set(x - 2, y - 7, i % 3 ? "R" : "Y");
            painter.set(x + 2, y - 4, i % 2 ? "7" : "E");
        }

        painter.rect(4, 36, 40, 2, "B");
        painter.rect(4, 30, 2, 8, "n");
        painter.rect(42, 30, 2, 8, "n");
    }

    painter.outline("k");
    painter.shadow(25, 36, 21, 3);

    return painter.grid;
}
