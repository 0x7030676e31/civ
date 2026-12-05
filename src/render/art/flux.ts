import { SHADOW_KEY, type PaletteKey } from "../../content/palette";
import { hash01 } from "../../core/rng";
import { createGrid, type KeyGrid } from "../pixels";
import { drum } from "./buildings";
import { Painter } from "./painter";

/*
 * The things made to deal with Flux, and what it does to a building that is fed it.
 */

export type Fill = "empty" | "half" | "full";

const frames = (draw: (frame: number) => KeyGrid) => Array.from({ length: 4 }, (_, frame) => draw(frame));

/** A clay jar whose cracks glow brighter the fuller it is. */
export function fluxJar(fill: Fill): KeyGrid[] {
    const level = { empty: 0, half: 1, full: 2 }[fill];

    return frames((frame) => {
        const painter = new Painter(16, 22, 4);

        painter.ball(8, 13, 6.5, 6.5, ["b", "B", "n", "N"]);
        painter.rect(5, 4, 7, 3, "B");
        painter.rect(4, 3, 9, 2, "n");
        painter.rect(5, 1, 7, 2, "G");
        painter.rect(3, 10, 11, 1, "s");

        const cracks: [number, number, number, number][] = [
            [6, 12, 8, 16],
            [8, 16, 7, 18],
            [10, 9, 12, 13],
            [4, 15, 6, 17],
            [12, 14, 10, 18],
            [7, 8, 5, 11],
        ];

        cracks.slice(0, level * 3).forEach((crack, index) => {
            const flare = fill === "full" && (index + frame) % 3 !== 0;

            painter.line(...crack, flare ? "M" : "m");
        });

        if (fill === "full") {
            painter.rect(6, 0, 5, 1, "m");
            painter.rect(7, -1, 3, 1, "M");
        }

        painter.outline("k");
        painter.shadow(10, 19, 7, 2.2);

        if (fill === "full") {
            // It will not stay stoppered.
            for (const [x, y, beat] of [
                [2, -1, 0],
                [14, 1, 1],
                [9, -2, 2],
                [4, 3, 3],
            ] as const) {
                painter.set(x, y - ((frame + beat) % 4 === 0 ? 1 : 0), "M");
            }
        }

        return painter.grid;
    });
}

/** A domed vault of stone, with a crystal at its crown that shows how full it is. */
export function fluxVault(fill: Fill, view: "s" | "n" | "w" = "s"): KeyGrid[] {
    return frames((frame) => {
        const painter = new Painter(48, 52, 4);

        drum(painter, 24, 42, 19, 17, ["g", "G", "w"]);

        for (let y = 29; y <= 42; y += 5) {
            for (let x = 7; x < 43; x += 7) {
                painter.rect(x + ((y / 5) % 2 < 1 ? 0 : 3), y + 2, 1, 3, "g");
            }
        }

        painter.ellipse(24, 25, 19.5, 7, "K");
        painter.ball(24, 19, 17, 11, ["k", "K", "g", "G"]);

        for (const x of [14, 24, 34]) {
            painter.line(x, 28, 24, 8, "n", 2);
        }

        const lit = fill !== "empty";
        const bright = fill === "full" && frame % 2 === 0;

        painter.polygon(
            [
                [24, 0],
                [28, 7],
                [24, 13],
                [20, 7],
            ],
            lit ? "P" : "g",
        );
        painter.polygon(
            [
                [24, 1],
                [21, 7],
                [24, 12],
            ],
            lit ? (bright ? "M" : "m") : "G",
        );

        if (fill === "full") {
            painter.rect(23, 4, 2, 3, "W");
        }

        // The hatch is round the front; turned, only its edge shows, and from behind none of it.
        if (view !== "n") {
            const x = view === "w" ? 11 : 24;
            const wide = view === "w" ? 0.55 : 1;

            painter.ellipse(x, 41, 8 * wide, 9, lit ? "m" : "g");
            painter.ellipse(x, 41, 7 * wide, 8, "B");
            painter.ellipse(x, 41, 5 * wide, 6, "n");
            painter.rect(x - 5 * wide, 40, 11 * wide, 2, "G");
            painter.ball(x, 41, 2 * wide + 0.4, 2, ["G", "w", "W"]);
        }

        painter.outline("k");
        painter.shadow(27, 48, 21, 4);

        if (fill === "full") {
            painter.set(18 - (frame % 2), 4 + frame, "M");
            painter.set(31 + (frame % 2), 9 - frame, "M");
        }

        return painter.grid;
    });
}

/** A pale standing stone cut with a rune, which burns while it has Flux. */
export function wardStone(lit: boolean): KeyGrid[] {
    return frames((frame) => {
        const painter = new Painter(14, 32, 3);

        painter.polygon(
            [
                [2, 28],
                [3, 8],
                [7, 1],
                [11, 7],
                [12, 28],
            ],
            lit ? "w" : "G",
        );
        painter.polygon(
            [
                [8, 2],
                [11, 7],
                [12, 28],
                [8, 28],
            ],
            lit ? "G" : "g",
        );
        painter.line(4, 8, 6, 3, lit ? "W" : "w");

        const rune: PaletteKey = lit ? (frame === 2 ? "i" : "U") : "K";

        painter.rect(6, 9, 2, 9, rune);
        painter.line(4, 11, 6, 14, rune);
        painter.line(10, 11, 8, 14, rune);
        painter.rect(5, 21, 4, 1, rune);
        painter.rect(6, 23, 2, 2, rune);

        if (lit) {
            painter.set(6, 9 + frame * 2, "W");
        }

        painter.ball(3, 29, 3.2, 2.2, ["g", "G", "w"]);
        painter.ball(11, 29, 3.2, 2.2, ["g", "G", "w"]);
        painter.outline("k");
        painter.shadow(9, 30, 7, 2.2);

        return painter.grid;
    });
}

// ───────────────────────── what Flux does to a building ─────────────────────────

const at = (grid: KeyGrid, x: number, y: number) =>
    x < 0 || y < 0 || x >= grid.width || y >= grid.height ? 0 : grid.pixels[y * grid.width + x]!;

const OUTLINE = "k".charCodeAt(0);
const SHADOW = SHADOW_KEY.charCodeAt(0);

/** Whether a pixel is part of the thing itself, within its rim. */
const body = (grid: KeyGrid, x: number, y: number) => {
    const key = at(grid, x, y);

    return key !== 0 && key !== OUTLINE && key !== SHADOW;
};

function recoloured(grid: KeyGrid, map: Partial<Record<PaletteKey, PaletteKey>>, share = 1): KeyGrid {
    const pixels = grid.pixels.slice();

    pixels.forEach((code, index) => {
        const to = map[String.fromCharCode(code) as PaletteKey];
        const x = index % grid.width;
        const y = Math.floor(index / grid.width);

        if (to && (share >= 1 || hash01(Math.floor(x / 3), Math.floor(y / 3), 9) < share)) {
            pixels[index] = to.charCodeAt(0);
        }
    });

    return { ...grid, pixels };
}

/** A building fed with Flux: its lights burn violet and bright seams run up its walls. */
export function infusedGrid(grid: KeyGrid): KeyGrid {
    const fed = recoloured(grid, { E: "m", Y: "M", q: "W" });

    for (const [index, across] of [0.24, 0.5, 0.78].entries()) {
        let x = Math.floor(grid.width * across);
        let bottom = grid.height - 1;

        while (bottom > 0 && !body(grid, x, bottom)) {
            bottom--;
        }

        // A seam climbs from the foot, kinking as it goes, for as long as there is something to climb.
        const length = 10 + Math.floor(hash01(index, grid.width, 4) * 14);

        for (let step = 0; step < length; step++) {
            const y = bottom - 2 - step;

            x += Math.floor(step / 3) % 2 === 0 ? (index % 2 === 0 ? 1 : -1) * Number(step % 2 === 0) : 0;
            x -= Math.floor(step / 3) % 2 === 1 ? (index % 2 === 0 ? 1 : -1) * Number(step % 2 === 0) : 0;

            if (body(grid, x, y)) {
                fed.pixels[y * grid.width + x] = "M".charCodeAt(0);

                if (body(grid, x + 1, y)) {
                    fed.pixels[y * grid.width + x + 1] = "P".charCodeAt(0);
                }
            }
        }
    }

    return fed;
}

/** Room added about a woken building for what grows out of it. */
const GROWTH = { side: 6, top: 10 };

/** A building stained through: gone violet, crystals bursting out of it, and an eye open. */
export function wokenGrid(grid: KeyGrid): KeyGrid {
    const stained = recoloured(
        recoloured(grid, { E: "m", Y: "M", q: "W" }),
        { R: "P", t: "m", r: "p", n: "P", N: "m", B: "p", s: "M", c: "7", G: "K", w: "g", F: "p", v: "P" },
        0.7,
    );
    const width = grid.width + GROWTH.side * 2;
    const height = grid.height + GROWTH.top;
    const wide = createGrid(width, height);

    for (let y = 0; y < grid.height; y++) {
        for (let x = 0; x < grid.width; x++) {
            wide.pixels[(y + GROWTH.top) * width + x + GROWTH.side] = stained.pixels[y * grid.width + x]!;
        }
    }

    // Where the thing stands and how high, to hang the eye and the crystals on.
    let left = width;
    let right = 0;
    let top = height;
    let foot = 0;

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (body(wide, x, y)) {
                left = Math.min(left, x);
                right = Math.max(right, x);
                top = Math.min(top, y);
                foot = Math.max(foot, y);
            }
        }
    }

    const painter = new Painter(width, height);
    const middle = Math.floor((left + right) / 2);
    const eye = Math.floor(top + (foot - top) * 0.38);
    const across = Math.max(3, Math.min(7, Math.floor((right - left) / 6)));

    const spike = (x: number, y: number, dx: number, dy: number) => {
        painter.polygon(
            [
                [x - 3, y],
                [x + dx, y + dy],
                [x + 3, y],
            ],
            "m",
        );
        painter.line(x, y - 1, x + dx, y + dy + 1, "M");
    };

    if (foot - top > 12) {
        painter.ellipse(middle, eye, across, across * 0.65, "W");
        painter.ellipse(middle, eye, across * 0.45, across * 0.55, "m");
        painter.rect(middle, eye - Math.floor(across * 0.4), 1, Math.ceil(across * 0.8), "k");
    }

    spike(left + 2, foot, -6, -Math.min(15, foot - top));
    spike(right - 2, foot, 6, -Math.min(18, foot - top));
    spike(middle + Math.floor((right - left) / 5), top + 5, 5, -9);
    painter.outline("p");

    painter.grid.pixels.forEach((code, index) => {
        if (code) {
            wide.pixels[index] = code;
        }
    });

    return wide;
}

/** A building the Mossback has brushed against: moss over its upper parts, creeping down. */
export function mossedGrid(grid: KeyGrid): KeyGrid {
    const green = ["F", "v", "V", "y"].map((key) => key.charCodeAt(0));
    const pixels = grid.pixels.map((code, index) => {
        const x = index % grid.width;
        const y = Math.floor(index / grid.width);

        if (!body(grid, x, y) || code === "k".charCodeAt(0)) {
            return code;
        }

        // Patches thin out towards the foot.
        const cover = 0.85 - (y / grid.height) * 0.7;

        return hash01(x >> 1, y >> 1, 71) < cover
            ? green[Math.floor(hash01(x, y, 72) * green.length)]!
            : code;
    });

    return { ...grid, pixels };
}

/** Colour drained away, as everything is inside a silence. */
export function hushedGrid(grid: KeyGrid): KeyGrid {
    return recoloured(grid, {
        R: "g",
        t: "G",
        r: "K",
        n: "G",
        N: "w",
        B: "g",
        b: "K",
        s: "w",
        c: "w",
        E: "w",
        Y: "W",
        e: "G",
        F: "g",
        v: "G",
        V: "G",
        y: "w",
        l: "w",
    });
}
