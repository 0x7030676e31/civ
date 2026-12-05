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
