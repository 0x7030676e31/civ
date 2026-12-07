import type { SiteKind } from "../../settlement/sites";
import type { KeyGrid } from "../pixels";
import {
    flame,
    frontGableRoof,
    frontWall,
    litWindow,
    sideRidgeRoof,
    stoneBase,
    THATCH,
    TILES,
    TIMBER,
    withSmoke,
} from "./buildings";
import { Painter } from "./painter";

/** Which side of a work faces the viewer: its front, its back, or side on with the front to the west. */
export type View = "s" | "n" | "w";

/*
 * The great works that close an age, drawn stage by stage, and the old places
 * that lie out in the wild.
 */

/** One round course of dry stone walling, its flat top seen from above. */
function course(painter: Painter, x: number, foot: number, rx: number, ry: number, height: number) {
    for (let dx = -rx; dx <= rx; dx++) {
        const across = dx / (rx + 0.5);
        const bulge = Math.round(Math.sqrt(1 - across * across) * ry);
        const face = across < -0.4 ? "w" : across < 0.45 ? "G" : "g";

        for (let up = 0; up < height; up++) {
            const row = Math.floor(up / 3);
            // Blocks break joint from one row to the next, and narrow towards the sides.
            const round = Math.round(Math.asin(across) * rx);
            const joint = up % 3 === 2 || (((round + row * 4) % 7) + 7) % 7 === 0;

            painter.set(x + dx, foot + bulge - up, joint ? (across < 0.45 ? "g" : "k") : face);
        }
    }

    // Turf has taken to the ledge, within a rim of capping stones.
    painter.ellipse(x + 0.5, foot - height + 0.5, rx + 0.5, ry + 0.5, "w");
    painter.ellipse(x + 0.5, foot - height + 1, rx - 1, ry - 1, "F");

    for (let i = 0; i < rx; i++) {
        const angle = i * 2.4;
        const out = 0.45 + ((i * 7) % 5) / 10;

        painter.set(
            x + Math.cos(angle) * (rx - 2) * out,
            foot - height + 1 + Math.sin(angle) * (ry - 2) * out,
            i % 3 ? "v" : "f",
        );
    }
}

/** A rough standing stone leaning a little, with a mark cut into it once the work is done. */
function menhir(painter: Painter, x: number, foot: number, height: number, lean: number, mark: boolean) {
    painter.polygon(
        [
            [x - 4, foot],
            [x - 3 + lean, foot - height * 0.55],
            [x - 2 + lean, foot - height + 2],
            [x + 1 + lean, foot - height],
            [x + 3 + lean, foot - height + 4],
            [x + 4, foot - height * 0.3],
            [x + 3, foot],
        ],
        "g",
    );
    painter.polygon(
        [
            [x - 3, foot - 1],
            [x - 2 + lean, foot - height * 0.55],
            [x - 1 + lean, foot - height + 2],
            [x + 1 + lean, foot - height + 2],
            [x + 1, foot - 1],
        ],
        "G",
    );
    painter.line(x - 2, foot - 3, x - 1 + lean, foot - height + 3, "w");
    // Moss creeping up from the ground.
    painter.rect(x - 3, foot - 2, 4, 2, "F");
    painter.set(x - 2, foot - 3, "v");

    if (mark) {
        const at = x + Math.round(lean * 0.6);

        painter.set(at, foot - height + 6, "E");
        painter.rect(at - 1, foot - height + 8, 3, 1, "E");
        painter.set(at, foot - height + 10, "E");
    }
}

/**
 * The great work of Embers: a stepped mound of dry stone with a passage into it,
 * standing stones about its foot and, once finished, a beacon burning on top.
 */
export function cairn(done: number, view: View = "s"): KeyGrid[] {
    const turned = view === "w";
    const width = turned ? 32 : 48;
    const middle = width / 2;
    // Turned it is narrower to the eye and reaches further back.
    const tiers = turned
        ? [
              { rx: 14, ry: 11, height: 9 },
              { rx: 10, ry: 8, height: 8 },
              { rx: 6, ry: 5, height: 7 },
          ]
        : [
              { rx: 21, ry: 8, height: 10 },
              { rx: 15, ry: 6, height: 8 },
              { rx: 9, ry: 4, height: 7 },
          ];
    const ground = turned ? 56 : 52;
    const tall = turned ? 74 : 66;

    return Array.from({ length: done === 3 ? 6 : 1 }, (_, frame) => {
        const painter = new Painter(width, tall, 4);
        const { rx, ry } = tiers[0]!;
        const back = ground - ry - 1;

        if (done === 3) {
            menhir(painter, middle - rx + 1, back + 3, 23, -1, true);
            menhir(painter, middle + rx - 1, back + 3, 20, 1, true);
        }

        if (done === 0) {
            // The ground marked out: a bed of rubble ringed with the first stones.
            painter.ellipse(middle, ground, rx, ry, "B");
            painter.ellipse(middle, ground, rx - 3, ry - 2, "n");

            for (let i = 0; i < 14; i++) {
                const angle = (i / 14) * Math.PI * 2;

                painter.ball(
                    middle + Math.cos(angle) * (rx - 1),
                    ground + Math.sin(angle) * (ry - 1),
                    2.6,
                    2,
                    ["g", "G", "w"],
                );
            }
        }

        let foot = ground;

        for (const tier of tiers.slice(0, done)) {
            course(painter, middle, foot, tier.rx, tier.ry, tier.height);
            foot -= tier.height + 1;
        }

        // Only from the front is the passage to be seen.
        if (done > 0 && view === "s") {
            // The passage in: two uprights and a lintel about the dark.
            const x = middle;
            const sill = ground + ry;

            painter.rect(x - 5, sill - 10, 11, 11, "k");
            painter.rect(x - 6, sill - 10, 3, 11, "w");
            painter.rect(x + 4, sill - 10, 3, 11, "G");
            painter.rect(x - 8, sill - 13, 17, 3, "w");
            painter.rect(x - 8, sill - 11, 17, 1, "g");

            if (done === 3) {
                painter.set(x, sill - 3, frame % 3 ? "e" : "E");
                painter.set(x - 1, sill - 2, "r");
                painter.set(x + 1, sill - 2, "r");
            }
        }

        if (done === 3) {
            // The beacon, burning in a bowl of stone.
            const phase = (frame / 6) * Math.PI * 2;

            painter.rect(middle - 5, foot - 2, 11, 4, "g");
            painter.rect(middle - 6, foot - 3, 13, 2, "w");
            flame(painter, middle, foot - 3, 4.5, phase);
            flame(painter, middle - 3, foot - 3, 2, phase + 2);
            flame(painter, middle + 3, foot - 3, 2, phase + 4);
        }

        painter.outline("k");

        if (done === 3) {
            menhir(painter, middle - rx + 2, ground + ry + 3, 11, -1, false);
            menhir(painter, middle + rx - 2, ground + ry + 2, 9, 1, false);
            painter.outline("k");
        } else {
            // Stones still waiting to be raised lie about it.
            for (let i = 0; i < 3 - done; i++) {
                painter.ball(5 + i * (width / 3), tall - 4 - (i % 2) * 2, 3.5, 2.5, ["g", "G", "w"]);
            }

            painter.outline("k");
        }

        painter.shadow(middle + 2, ground + 3, rx + 2, ry + 3);

        return painter.grid;
    });
}

/** A banner hanging from a rod, stirring a little. */
function banner(painter: Painter, x: number, top: number, sway: number) {
    painter.rect(x - 1, top, 7, 1, "B");
    painter.rect(x, top + 1, 5, 9, "u");
    painter.rect(x, top + 10, 2, 2 + sway, "u");
    painter.rect(x + 3, top + 10, 2, 3 - sway, "u");
    painter.rect(x + 2, top + 3, 1, 5, "Y");
    painter.rect(x + 1, top + 4, 3, 1, "Y");
}

/** A beam running up a gable and on past the ridge, ending in a carved head. */
function horns(painter: Painter, x: number, y: number) {
    for (const lean of [-1, 1]) {
        painter.line(x, y + 1, x + lean * 5, y - 6, "B", 2);
        painter.rect(x + lean * 5 - (lean < 0 ? 1 : 0), y - 7, 3, 2, "Y");
    }
}

/** The corner posts, wall planks and rafters of a hall still going up. */
function framing(painter: Painter, done: number, left: number, width: number, foot: number) {
    const wall = [0, 9, 18][done]!;
    const post = Math.max(5, wall + 2);

    if (wall) {
        frontWall(painter, left, foot, width, wall, TIMBER, 4);
    }

    for (let i = 0; i < 4; i++) {
        const x = left + Math.round((i * (width - 3)) / 3);

        painter.rect(x, foot - post, 3, post, "b");
        painter.rect(x, foot - post, 1, post, "B");
    }

    if (done < 2) {
        // Timber stacked and waiting.
        for (let log = 0; log < 3 - done; log++) {
            painter.rect(left + 8, foot + 5 + log * 2, 20 - log * 3, 2, log % 2 ? "n" : "N");
        }
    }
}

/**
 * The great work of Hearth: a long hall under a deep thatch, with a porch
 * gable over its doors, crossed beams at the ends of the ridge and banners.
 */
export function greatHall(done: number, view: View = "s"): KeyGrid[] {
    if (view === "w") {
        return hallEnd(done);
    }

    const frames = Array.from({ length: done === 3 ? 8 : 1 }, (_, frame) => {
        const painter = new Painter(64, 80, 3);
        const foot = 68;
        const sway = frame % 4 < 2 ? 0 : 1;

        stoneBase(painter, 3, foot, 58, 6);

        if (done < 3) {
            framing(painter, done, 5, 54, foot);

            if (done === 2) {
                for (let x = 7; x <= 47; x += 10) {
                    painter.line(x, foot - 18, x + 5, foot - 36, "n", 2);
                    painter.line(x + 10, foot - 18, x + 5, foot - 36, "n", 2);
                }

                painter.rect(11, foot - 37, 42, 2, "B");
            }
        } else {
            const eave = foot - 18;

            frontWall(painter, 5, foot, 54, 18, TIMBER, 4);

            for (const x of [5, 18, 43, 56]) {
                painter.rect(x, eave, 3, 18, "b");
                painter.rect(x, eave, 1, 18, "B");
            }

            sideRidgeRoof(painter, 1, eave, 62, 32, THATCH);
            horns(painter, 6, eave - 22);
            horns(painter, 58, eave - 22);

            // The smoke hole, with a little roof of its own.
            if (view === "n") {
                painter.rect(27, eave - 28, 10, 6, "b");
                frontGableRoof(painter, 25, eave - 27, 14, 5, 3, TILES, "b");
            }

            for (const x of [10, 49]) {
                litWindow(painter, x, foot - 13, 5, 7);
            }

            if (view === "s") {
                // The porch: a gable of its own, carried forward over double doors.
                frontWall(painter, 22, foot + 2, 20, 18, TIMBER, 4);
                frontGableRoof(painter, 17, foot - 15, 30, 17, 16, TILES, "n");
                horns(painter, 32, foot - 49);
                painter.rect(30, foot - 27, 5, 5, "b");
                painter.rect(31, foot - 26, 3, 3, "E");
                painter.rect(25, foot - 13, 14, 15, "k");
                painter.rect(26, foot - 12, 5, 14, "B");
                painter.rect(33, foot - 12, 5, 14, "B");
                painter.rect(26, foot - 13, 12, 1, "s");
                painter.set(30, foot - 5, "Y");
                painter.set(33, foot - 5, "Y");

                for (const x of [20, 41]) {
                    painter.rect(x, foot - 15, 3, 17, "b");
                    painter.rect(x, foot - 15, 1, 17, "n");
                }

                painter.rect(24, foot + 2, 16, 3, "G");
                painter.rect(24, foot + 2, 16, 1, "w");
            } else {
                for (const x of [23, 36]) {
                    litWindow(painter, x, foot - 13, 5, 7);
                }
            }

            banner(painter, 17, eave + 1, sway);
            banner(painter, 42, eave + 1, 1 - sway);
        }

        painter.outline("k");
        painter.shadow(34, foot + 6, 33, 4);

        return painter.grid;
    });

    // Smoke rises from the hearth within.
    return done === 3 ? smoking(frames, view === "n" ? 32 : 49, view === "n" ? 17 : 22) : frames;
}

/** Lays rising smoke over frames that already move. */
function smoking(frames: KeyGrid[], x: number, y: number): KeyGrid[] {
    return frames.map((frame, index) => withSmoke(frame, x, y, frames.length)[index]!);
}

/**
 * A carved post before the end of the hall its doors are on, bearing the head
 * of a beast that looks out along the path.
 */
function beastPost(painter: Painter, foot: number) {
    painter.rect(2, foot - 32, 4, 35, "B");
    painter.rect(2, foot - 32, 2, 35, "n");

    // Rings of carving, painted as the banners are.
    for (const [up, key] of [
        [27, "R"],
        [18, "u"],
        [9, "R"],
    ] as const) {
        painter.rect(2, foot - up, 4, 3, key);
        painter.set(3, foot - up + 1, "Y");
        painter.rect(2, foot - up + 3, 4, 1, "b");
    }

    // The neck sweeps up and back, its mane cut in notches.
    painter.polygon(
        [
            [2, foot - 31],
            [6, foot - 31],
            [9, foot - 37],
            [7, foot - 42],
            [3, foot - 39],
        ],
        "n",
    );

    for (const [x, up] of [
        [7, 34],
        [8, 37],
        [7, 40],
    ] as const) {
        painter.rect(x, foot - up, 2, 1, "B");
    }

    // The head: brow and long snout above, the jaw dropped open beneath.
    painter.polygon(
        [
            [-2, foot - 41],
            [2, foot - 44],
            [7, foot - 44],
            [8, foot - 40],
            [3, foot - 39],
            [-2, foot - 39],
        ],
        "N",
    );
    painter.rect(-1, foot - 38, 5, 1, "r");
    painter.rect(0, foot - 37, 5, 2, "n");
    painter.set(0, foot - 39, "c");
    painter.set(-2, foot - 41, "B");
    painter.rect(2, foot - 42, 2, 1, "k");
    painter.set(3, foot - 42, "E");
    painter.rect(1, foot - 43, 4, 1, "s");
    // Its crest and ear, tipped with gilt like the horns of the roof.
    painter.line(5, foot - 44, 8, foot - 48, "B", 2);
    painter.rect(8, foot - 49, 2, 2, "Y");
    painter.line(3, foot - 44, 3, foot - 47, "n");
    painter.set(3, foot - 48, "Y");
    // A footing stone.
    painter.ball(4, foot + 3, 4, 2.4, ["g", "G", "w"]);
}

/** The hall end on: its gable towards us and the long roof running back. */
function hallEnd(done: number): KeyGrid[] {
    const frames = Array.from({ length: done === 3 ? 8 : 1 }, (_, frame) => {
        const painter = new Painter(48, 92, 3);
        const foot = 80;
        const sway = frame % 4 < 2 ? 0 : 1;

        stoneBase(painter, 3, foot, 42, 6);

        if (done < 3) {
            // The floor reaches as far back as the hall will.
            painter.rect(5, 38, 38, foot - 38, "G");
            painter.rect(7, 40, 34, foot - 42, "g");

            for (const x of [5, 40]) {
                painter.rect(x, 34, 3, 9, "b");
                painter.rect(x, 52, 3, 9, "b");
            }

            framing(painter, done, 5, 38, foot);

            if (done === 2) {
                for (const eave of [foot - 18, 30]) {
                    painter.line(5, eave, 24, eave - 15, "n", 2);
                    painter.line(42, eave, 24, eave - 15, "n", 2);
                    painter.rect(5, eave, 38, 1, "B");
                }

                painter.rect(23, 15, 2, 48, "B");
            }
        } else {
            const eave = foot - 18;

            frontWall(painter, 5, foot, 38, 18, TIMBER, 4);
            frontGableRoof(painter, 1, eave, 46, 17, 32, THATCH, "n");

            // Timbering across the gable, and the boards that edge it.
            painter.rect(12, eave - 6, 24, 1, "b");
            painter.rect(23, eave - 13, 2, 13, "b");
            painter.line(1, eave, 24, eave - 17, "R", 2);
            painter.line(24, eave - 17, 46, eave, "r", 2);
            horns(painter, 24, eave - 18);
            horns(painter, 24, eave - 49);

            // The smoke hole astride the ridge.
            painter.rect(20, eave - 36, 9, 5, "b");
            frontGableRoof(painter, 18, eave - 35, 13, 5, 5, TILES, "b");

            for (const x of [5, 40]) {
                painter.rect(x, eave, 3, 18, "b");
                painter.rect(x, eave, 1, 18, "B");
            }

            for (const x of [12, 31]) {
                litWindow(painter, x, foot - 13, 5, 7);
            }

            banner(painter, 22, eave + 1, sway);
        }

        painter.outline("k");

        if (done === 3) {
            const post = new Painter(48, 92, 3);

            beastPost(post, foot);
            post.outline("k");
            post.grid.pixels.forEach((key, index) => {
                if (key) {
                    painter.grid.pixels[index] = key;
                }
            });
        }

        painter.shadow(27, foot + 6, 24, 4);

        return painter.grid;
    });

    return done === 3 ? smoking(frames, 24, 18) : frames;
}

/** A clump of leafy growth, lit from above, at the foot of old stonework. */
function bush(painter: Painter, x: number, y: number, size = 1) {
    painter.ball(x, y, 5 * size, 3.6 * size, ["f", "F", "v", "V"]);
    painter.ball(x - 3 * size, y + 1, 3.4 * size, 2.6 * size, ["F", "v", "V", "y"]);
    painter.set(x + 1, y - 2 * size, "y");
}

/** A block of old stone, lit from the top left and a little weathered. */
function stone(painter: Painter, x: number, y: number, width: number, height: number) {
    painter.rect(x, y, width, height, "N");
    painter.rect(x, y, width, 2, "s");
    painter.rect(x, y, 2, height, "s");
    painter.rect(x + width - 2, y + 2, 2, height - 2, "n");
    painter.rect(x, y + height - 2, width, 2, "n");
    painter.set(x + Math.floor(width / 2), y + Math.floor(height / 2), "B");
}

/** What stands at each kind of old place. */
export function siteGrid(kind: SiteKind): KeyGrid {
    const painter = new Painter(48, 40, 4);

    if (kind === "ruin") {
        // A tall column with its capital, a short broken block, a second column snapped at the top, and rubble before them.
        stone(painter, 7, 11, 7, 24);
        painter.rect(5, 8, 11, 4, "s");
        painter.rect(5, 11, 11, 1, "n");
        painter.rect(6, 35, 9, 2, "n");

        stone(painter, 20, 24, 8, 11);
        painter.rect(20, 23, 8, 2, "s");

        stone(painter, 31, 15, 7, 20);
        // The snapped top, slanting down to the right.
        painter.polygon(
            [
                [30, 15],
                [38, 15],
                [38, 12],
                [34, 9],
                [30, 13],
            ],
            "N",
        );
        painter.line(30, 13, 34, 9, "s");

        painter.rect(38, 27, 7, 9, "N");
        painter.rect(38, 27, 7, 2, "s");
        painter.rect(43, 29, 2, 7, "n");
        stone(painter, 13, 32, 9, 4);
        painter.rect(22, 34, 8, 2, "N");
        bush(painter, 5, 35);
        bush(painter, 42, 36, 0.9);
    } else if (kind === "barrow") {
        painter.ball(24, 29, 21, 12, ["f", "F", "v", "V"]);
        bush(painter, 8, 34);
        bush(painter, 41, 34, 0.9);
        stone(painter, 16, 24, 16, 12);
        painter.rect(19, 27, 10, 9, "k");
        painter.rect(14, 21, 20, 4, "N");
        painter.rect(14, 21, 20, 1, "s");
        painter.set(22, 31, "M");
        painter.set(26, 31, "M");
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
    } else if (kind === "city") {
        // A walled town sunk into the ground: a tall central tower and shorter ones, rounded crenels, a gate in the wall.
        stone(painter, 3, 22, 42, 14);

        for (const [x, height, width] of [
            [4, 14, 8],
            [17, 22, 9],
            [30, 15, 8],
            [39, 11, 7],
        ] as const) {
            stone(painter, x, 24 - height, width, height);
            painter.rect(x - 1, 22 - height, width + 2, 3, "s");
            painter.rect(x - 1, 24 - height, width + 2, 1, "n");

            // Crenels along the top, rounded off.
            for (let notch = x - 1; notch < x + width; notch += 3) {
                painter.rect(notch, 19 - height, 2, 3, "s");
                painter.set(notch, 19 - height, "N");
            }

            painter.rect(x + Math.floor(width / 2) - 1, 28 - height, 2, 3, "k");
        }

        // The gate, broken at one corner.
        painter.rect(11, 28, 8, 8, "k");
        painter.rect(10, 27, 10, 2, "s");
        painter.rect(19, 30, 2, 6, "N");
        stone(painter, 3, 33, 6, 4);
        bush(painter, 6, 36);
        bush(painter, 42, 36, 0.9);
    } else if (kind === "vault") {
        painter.ball(24, 33, 22, 8, ["f", "F", "v", "V"]);
        painter.rect(12, 13, 24, 22, "K");
        painter.rect(12, 13, 24, 2, "G");
        painter.rect(12, 15, 2, 20, "g");
        painter.rect(34, 15, 2, 20, "k");
        painter.rect(17, 19, 14, 16, "g");
        painter.rect(23, 19, 2, 16, "k");

        for (const x of [19, 28]) {
            painter.rect(x, 25, 1, 5, "M");
            painter.set(x, 24, "m");
        }

        painter.ball(24, 14, 3, 2.4, ["P", "m", "M"]);
        bush(painter, 6, 35);
        bush(painter, 42, 36, 0.9);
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
