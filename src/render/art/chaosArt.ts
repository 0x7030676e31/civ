import { SHADOW_KEY, type PaletteKey } from "../../content/palette";
import { createRng, hash01 } from "../../core/rng";
import type { OutbreakKind } from "../../chaos/outbreaks";
import type { KeyGrid } from "../pixels";
import { Painter } from "./painter";

/*
 * How chaos looks where it breaks out: a heart that moves, and things that
 * sprout around it.
 */

type Chaotic = Exclude<OutbreakKind, "strangers">;

/** The crack, rot or stones at the middle of an outbreak. */
export function heartFrames(kind: Chaotic): KeyGrid[] {
    return Array.from({ length: 8 }, (_, frame) => {
        const painter = new Painter(30, 34, 3);
        const phase = (frame / 8) * Math.PI * 2;
        const rng = createRng(41);

        if (kind === "leak" || kind === "embers") {
            const [dark, mid, bright] = (kind === "leak" ? ["p", "m", "M"] : ["r", "e", "Y"]) as PaletteKey[];

            // A jagged crack with light welling out of it.
            const crack: [number, number][] = [
                [3, 28],
                [9, 25],
                [13, 28],
                [18, 24],
                [23, 27],
                [28, 25],
            ];

            for (let i = 0; i + 1 < crack.length; i++) {
                painter.line(...crack[i]!, ...crack[i + 1]!, "k", 3);
                painter.line(crack[i]![0] + 1, crack[i]![1], crack[i + 1]![0] + 1, crack[i + 1]![1], mid!);
            }

            painter.ellipse(16, 26, 5 + Math.sin(phase), 2, dark!);
            painter.ellipse(16, 26, 2.5 + Math.sin(phase) * 0.8, 1, bright!);

            for (let mote = 0; mote < 7; mote++) {
                const rise = (frame / 8 + rng.next()) % 1;
                const x = 8 + rng.next() * 16 + Math.sin(phase + mote) * 1.5;

                painter.set(x, 24 - rise * 20, rise < 0.5 ? bright! : mid!);

                if (rise < 0.3) {
                    painter.set(x, 25 - rise * 20, mid!);
                }
            }
        } else if (kind === "timepocket") {
            // Spars of ice standing round a patch where nothing moves but the frost.
            painter.ellipse(15, 27, 12, 4, "z");
            painter.ellipse(15, 26.5, 9, 3, "W");

            for (const [x, height, lean] of [
                [7, 12, -3],
                [22, 10, 3],
                [15, 19, 0],
                [11, 7, -1],
                [19, 6, 2],
            ] as const) {
                painter.polygon(
                    [
                        [x - 2, 27],
                        [x + lean, 27 - height],
                        [x + 3, 27],
                    ],
                    "z",
                );
                painter.line(x - 1, 26, x + lean, 28 - height, "W");
                painter.line(x + 1, 26, x + lean + 1, 29 - height, "U");
            }

            for (let flake = 0; flake < 6; flake++) {
                const fall = (frame / 8 + rng.next()) % 1;

                painter.set(3 + rng.next() * 24 + Math.sin(phase + flake) * 2, 2 + fall * 20, "W");
            }
        } else if (kind === "bloom") {
            const swell = Math.sin(phase) * 0.8;

            const cap = (
                x: number,
                y: number,
                radius: number,
                ramp: [PaletteKey, PaletteKey, PaletteKey],
            ) => {
                painter.polygon(
                    [
                        [x - radius * 0.35, 28],
                        [x - radius * 0.25, y],
                        [x + radius * 0.3, y],
                        [x + radius * 0.45, 28],
                    ],
                    "c",
                );
                painter.ball(x, y, radius, radius * 0.62, ramp);
                painter.ellipse(x - radius * 0.4, y - radius * 0.15, 1.2, 1, "W");
                painter.ellipse(x + radius * 0.3, y - radius * 0.3, 1.1, 0.9, "W");
            };

            painter.ellipse(15, 28, 13, 3, "F");
            cap(7, 20 - swell * 0.5, 5, ["p", "P", "m"]);
            cap(18, 12 - swell, 10 + swell * 0.4, ["r", "R", "t"]);
            cap(25, 22 + swell * 0.5, 4, ["e", "E", "Y"]);

            for (let mote = 0; mote < 6; mote++) {
                const rise = (frame / 8 + rng.next()) % 1;

                painter.set(4 + rng.next() * 22, 24 - rise * 22, rise < 0.5 ? "Y" : "M");
            }
        } else if (kind === "hollow") {
            // A pit with a rim of torn earth and a light a long way down.
            painter.ellipse(15, 26, 13, 6, "B");
            painter.ellipse(15, 26.5, 11, 4.8, "k");
            painter.ellipse(15, 27.5, 6 + Math.sin(phase) * 0.8, 2.4, "p");
            painter.ellipse(15, 28, 2.5, 1, "P");

            for (const [x, y, size, turn] of [
                [7, 15, 3.6, 0],
                [18, 8, 5, 2],
                [25, 17, 2.8, 4],
                [13, 2, 2, 1],
            ] as const) {
                const bob = Math.sin(phase + turn) * 1.6;

                painter.ball(x, y + bob, size, size * 0.8, ["K", "g", "G", "w"]);
                painter.line(x - 1, y + bob + size * 0.5, x + 1, y + bob + size + 1, "g");
            }

            for (let mote = 0; mote < 6; mote++) {
                const fall = (frame / 8 + rng.next()) % 1;

                painter.set(6 + rng.next() * 18, 6 + fall * 20, fall > 0.6 ? "m" : "M");
            }
        } else if (kind === "echo") {
            // A ribbon of pale light that never stops winding.
            painter.ellipse(15, 28, 10, 3, "U");

            for (let y = 1; y < 28; y++) {
                const along = y / 28;
                const x = 15 + Math.sin(y / 4 + phase) * 4;
                const wide = Math.max(0.5, Math.sin(along * Math.PI) * 4);

                painter.rect(x - wide, y, wide * 2, 1, "U");
                painter.rect(x - wide * 0.4, y, Math.max(1, wide * 0.8), 1, "i");
            }

            for (let mote = 0; mote < 7; mote++) {
                const rise = (frame / 8 + rng.next()) % 1;

                painter.set(3 + rng.next() * 24, 26 - rise * 24, "W");
            }
        } else if (kind === "silence") {
            // A dull weight hanging still over ground gone to ash.
            painter.ellipse(15, 27, 12, 4, "g");
            painter.ellipse(15, 27, 8, 2.6, "K");

            const sink = Math.round(Math.sin(phase));

            painter.ball(15, 14 + sink, 7, 7, ["k", "K", "g", "G"]);
            painter.ellipse(15, 14 + sink, 10, 2, "G");
            painter.ball(15, 13 + sink, 5, 4.5, ["k", "K", "g"]);

            for (let flake = 0; flake < 5; flake++) {
                const fall = (frame / 8 + rng.next()) % 1;

                painter.set(5 + rng.next() * 20, 4 + fall * 22, "w");
            }
        } else if (kind === "blight") {
            painter.ellipse(15, 27, 12, 4, "K");
            painter.ellipse(15, 26, 8, 3, "g");

            // Dead stalks, bowed and slowly writhing.
            for (let stalk = 0; stalk < 6; stalk++) {
                const x = 6 + stalk * 3.6;
                const height = 8 + rng.next() * 9;
                const bend = Math.sin(phase + stalk * 1.7) * 2;

                painter.line(x, 27, x + bend, 27 - height, "g");
                painter.ball(x + bend, 27 - height, 1.8, 1.8, ["K", "g", "w"]);
            }
        } else {
            // A ring of leaning stones that nobody set there, each with an eye that opens in turn.
            for (let stone = 0; stone < 5; stone++) {
                const angle = (stone / 5) * Math.PI * 2 + 0.6;
                const x = 15 + Math.cos(angle) * 10;
                const y = 25 + Math.sin(angle) * 4;

                painter.ball(x, y - 4, 2.6, 5, ["K", "g", "G"]);

                if ((frame + stone * 3) % 8 < 2) {
                    painter.set(x - 1, y - 5, "M");
                    painter.set(x + 1, y - 5, "M");
                }
            }

            for (let wisp = 0; wisp < 3; wisp++) {
                const turn = phase + (wisp * Math.PI * 2) / 3;

                painter.ball(15 + Math.cos(turn) * 6, 12 + Math.sin(turn) * 3, 1.5, 1.5, ["w", "W", "W"]);
            }
        }

        painter.outline("k");

        return painter.grid;
    });
}

/** Small things that sprout around an outbreak. */
export function sproutGrid(kind: Chaotic, variant: number): KeyGrid {
    const painter = new Painter(12, 16, 1);
    const lean = (variant % 3) - 1;

    if (kind === "leak") {
        painter.polygon(
            [
                [3, 14],
                [6 + lean * 2, 3 + (variant % 2) * 3],
                [9, 14],
            ],
            "P",
        );
        painter.line(5, 13, 6 + lean, 6, "M");
        painter.polygon(
            [
                [1, 14],
                [2, 9],
                [4, 14],
            ],
            "m",
        );
    } else if (kind === "timepocket") {
        painter.ellipse(6, 13, 4, 1.6, "W");
        painter.polygon(
            [
                [4, 13],
                [6 + lean, 5 + (variant % 3) * 2],
                [8, 13],
            ],
            "z",
        );
        painter.line(5, 12, 6 + lean, 7 + (variant % 3) * 2, "W");
    } else if (kind === "bloom") {
        const colours: [PaletteKey, PaletteKey, PaletteKey] = (
            [
                ["r", "R", "t"],
                ["p", "P", "m"],
                ["e", "E", "Y"],
            ] as const
        )[variant % 3]!.slice() as [PaletteKey, PaletteKey, PaletteKey];

        if (variant < 3) {
            const size = 3 + (variant % 2);

            painter.rect(5, 10, 3, 5, "c");
            painter.ball(6.5, 9, size + 0.5, size * 0.65, colours);
            painter.set(5, 8, "W");
            painter.set(8, 9, "W");
        } else {
            painter.line(6, 14, 6 + lean, 8, "v");
            painter.line(6, 12, 3, 10, "V");
            painter.ball(6 + lean, 6, 3, 2.6, [colours[1], colours[1], colours[2]]);
            painter.set(6 + lean, 6, "Y");
        }
    } else if (kind === "hollow") {
        painter.ball(6 + lean, 6 + (variant % 4), 2.6, 2.2, ["K", "g", "G"]);
        painter.ellipse(6, 14, 3, 1, "B");
    } else if (kind === "echo") {
        painter.line(6, 14, 6 + lean * 2, 7, "U");
        painter.line(6 + lean * 2, 7, 6 - lean, 3 + (variant % 3), "i");
    } else if (kind === "silence") {
        painter.line(6, 14, 6 + lean, 10, "g");
        painter.line(4, 14, 3, 11, "G");
        painter.set(8, 12 - (variant % 3), "w");
    } else if (kind === "blight") {
        painter.line(6, 14, 6 + lean * 2, 6, "g");
        painter.line(6, 10, 3, 7, "g");
        painter.ball(6 + lean * 2, 6, 1.6, 1.6, ["K", "g", "w"]);
    } else if (kind === "embers") {
        painter.line(2, 14, 6, 12, "r", 2);
        painter.line(6, 12, 10, 14, "e");
        painter.set(5 + lean, 10 - (variant % 4), "Y");
    } else {
        painter.ball(6, 12, 2.5, 2.8, ["K", "g", "G"]);
        painter.set(6, 11, "M");
    }

    painter.outline("k");

    return painter.grid;
}

/** The coat colours of a marked animal, by how bright the original was. */
const TAINT: Partial<Record<string, PaletteKey>> = {
    b: "p",
    B: "p",
    n: "K",
    N: "g",
    s: "g",
    c: "G",
    W: "G",
    w: "g",
    G: "K",
    g: "p",
    K: "p",
    R: "m",
    E: "m",
    e: "P",
};

/** Redraws an animal as chaos leaves it: its coat drained dark, with veins of light through it. */
export function taint(grid: KeyGrid, seed: number): KeyGrid {
    const pixels = grid.pixels.slice();

    pixels.forEach((code, index) => {
        if (!code || code === SHADOW_KEY.charCodeAt(0)) {
            return;
        }

        const x = index % grid.width;
        const y = Math.floor(index / grid.width);
        const key = String.fromCharCode(code);

        if (key === "k") {
            return;
        }

        // Veins run in short diagonal strokes.
        const vein = hash01((x + y) >> 1, (x - y) >> 2, seed) > 0.93;

        pixels[index] = (vein ? (hash01(x, y, seed) > 0.5 ? "m" : "P") : (TAINT[key] ?? "p")).charCodeAt(0);
    });

    return { ...grid, pixels };
}

/** A stone that has come adrift, in one of three sizes. */
export function driftGrid(size: number): KeyGrid {
    const painter = new Painter(10, 10, 1);

    painter.ball(5, 5, 2 + size, 1.6 + size * 0.8, ["K", "g", "G", "w"]);
    painter.outline("k");

    return painter.grid;
}
