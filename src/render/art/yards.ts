import { SHADOW_KEY } from "../../content/palette";
import { createGrid, type KeyGrid } from "../pixels";
import { Painter } from "./painter";

/*
 * Every building with a way in has its working things about it. Seen from front
 * or back, it stands a little back and they are set out either side of the door.
 * Turned side on, it covers a narrow, deep plot: it stands towards the back,
 * level with where the path meets its side, with the yard in front of it.
 */

/** Everything is measured from the middle of the plot and the line its front edge rests on. */
interface Plot {
    painter: Painter;
    middle: number;
    front: number;
}

type Yard = (plot: Plot) => void;

function crate(painter: Painter, left: number, bottom: number, size: number) {
    painter.rect(left, bottom - size, size, size, "N");
    painter.rect(left, bottom - size, size, 2, "s");
    painter.rect(left, bottom - Math.ceil(size / 2), size, 1, "B");
    painter.rect(left + size - 2, bottom - size + 2, 2, size - 2, "n");
}

function barrel(painter: Painter, x: number, bottom: number) {
    painter.rect(x - 3, bottom - 8, 7, 8, "n");
    painter.rect(x + 2, bottom - 8, 2, 8, "B");
    painter.rect(x - 3, bottom - 6, 7, 1, "b");
    painter.rect(x - 3, bottom - 3, 7, 1, "b");
    painter.ellipse(x + 0.5, bottom - 8, 3.5, 1.6, "N");
}

function sack(painter: Painter, x: number, bottom: number) {
    painter.ball(x, bottom - 3.5, 3.6, 4, ["n", "N", "s"]);
    painter.rect(x - 1, bottom - 9, 3, 2, "N");
    painter.rect(x - 1, bottom - 7, 3, 1, "B");
}

/** Cut wood, ends towards us. */
function logs(painter: Painter, left: number, bottom: number, count: number) {
    for (let row = 0; row < 2; row++) {
        for (let log = 0; log < count - row; log++) {
            const x = left + log * 5 + row * 2.5 + 2.5;
            const y = bottom - 2.5 - row * 4;

            painter.ball(x, y, 2.8, 2.6, ["b", "B", "n"]);
            painter.ellipse(x, y, 1.3, 1.2, "N");
        }
    }
}

function bush(painter: Painter, x: number, bottom: number, radius = 4) {
    painter.ball(x, bottom - radius, radius, radius, ["f", "F", "v"]);
}

function fire(painter: Painter, x: number, bottom: number) {
    painter.ellipse(x, bottom - 2, 6, 2.6, "g");

    for (const [across, up] of [
        [-5, 2],
        [5, 2],
        [-3, 0],
        [3, 0],
        [0, 4],
    ] as const) {
        painter.ball(x + across, bottom - up - 1, 1.8, 1.5, ["g", "G", "w"]);
    }

    painter.polygon(
        [
            [x - 3, bottom - 2],
            [x, bottom - 10],
            [x + 3, bottom - 2],
        ],
        "e",
    );
    painter.polygon(
        [
            [x - 1.5, bottom - 2],
            [x, bottom - 7],
            [x + 2, bottom - 2],
        ],
        "E",
    );
    painter.rect(x, bottom - 3, 1, 2, "Y");
}

function stone(painter: Painter, x: number, bottom: number, height: number) {
    painter.rect(x - 2, bottom - height, 5, height, "G");
    painter.rect(x + 1, bottom - height, 2, height, "g");
    painter.rect(x - 1, bottom - height - 1, 3, 1, "w");
}

function pot(painter: Painter, x: number, bottom: number, size: number) {
    painter.ball(x, bottom - size, size, size, ["r", "R", "t"]);
    painter.rect(x - Math.floor(size / 2), bottom - size * 2 - 1, size, 2, "R");
    painter.rect(x - Math.floor(size / 2), bottom - size * 2 - 1, size, 1, "b");
}

/** A skin stretched out to dry on a frame. */
function dryingRack(painter: Painter, left: number, bottom: number) {
    painter.rect(left, bottom - 13, 2, 13, "B");
    painter.rect(left + 10, bottom - 13, 2, 13, "b");
    painter.rect(left, bottom - 13, 12, 1, "n");
    painter.polygon(
        [
            [left + 2, bottom - 12],
            [left + 10, bottom - 12],
            [left + 9, bottom - 4],
            [left + 6, bottom - 6],
            [left + 3, bottom - 3],
        ],
        "s",
    );
    painter.rect(left + 5, bottom - 10, 2, 2, "R");
}

/** A run of picket fence with flowers growing behind it. */
function garden(painter: Painter, left: number, bottom: number, width: number) {
    for (let x = 2; x < width - 1; x += 3) {
        painter.set(left + x, bottom - 7 - (x % 2), x % 2 === 0 ? "7" : "t");
        painter.rect(left + x - 1, bottom - 6, 3, 2, "F");
    }

    for (let x = 0; x < width - 1; x += 5) {
        painter.rect(left + x, bottom - 6, 2, 6, "N");
        painter.rect(left + x, bottom - 7, 2, 1, "s");
    }

    painter.rect(left, bottom - 4, width, 1, "n");
}

/** An anvil on its stump. */
function anvil(painter: Painter, x: number, bottom: number) {
    painter.rect(x - 3, bottom - 11, 7, 8, "B");
    painter.ellipse(x + 0.5, bottom - 3, 3.5, 1.5, "b");
    painter.rect(x - 6, bottom - 16, 13, 3, "G");
    painter.rect(x - 6, bottom - 16, 13, 1, "w");
    painter.rect(x - 2, bottom - 13, 5, 2, "g");
}

/** A trough of water to quench in. */
function trough(painter: Painter, left: number, bottom: number) {
    painter.rect(left, bottom - 7, 9, 7, "n");
    painter.rect(left + 1, bottom - 7, 7, 2, "u");
    painter.rect(left, bottom - 3, 9, 1, "b");
}

function coal(painter: Painter, x: number, bottom: number) {
    painter.ball(x + 1, bottom - 3, 5, 4, ["k", "b", "g"]);
    painter.ball(x - 2, bottom - 1, 3, 2, ["k", "b", "g"]);
}

/** Flagstones, `rows` deep, ending at the front. */
function paving(painter: Painter, middle: number, bottom: number, rows: number) {
    for (let row = 0; row < rows; row++) {
        const y = bottom - (rows - row) * 4;

        for (let x = -7 + (row % 2) * 3; x < 6; x += 6) {
            painter.rect(middle + x, y, 5, 3, "G");
            painter.rect(middle + x, y, 5, 1, "w");
        }
    }
}

function brazier(painter: Painter, x: number, bottom: number) {
    painter.rect(x - 1, bottom - 12, 3, 8, "w");
    painter.rect(x - 3, bottom - 5, 7, 2, "G");
    painter.rect(x - 3, bottom - 14, 7, 2, "c");
    painter.polygon(
        [
            [x - 2, bottom - 14],
            [x + 0.5, bottom - 20],
            [x + 3, bottom - 14],
        ],
        "e",
    );
    painter.rect(x, bottom - 17, 1, 3, "Y");
}

function millstone(painter: Painter, x: number, bottom: number) {
    painter.ball(x, bottom - 6, 6.5, 6, ["g", "G", "w"]);
    painter.ellipse(x, bottom - 6, 1.8, 1.6, "k");
}

function planks(painter: Painter, left: number, bottom: number) {
    for (let layer = 0; layer < 4; layer++) {
        painter.rect(left + (layer % 2), bottom - 4 - layer * 3, 17, 2, "N");
        painter.rect(left + (layer % 2), bottom - 2 - layer * 3, 17, 1, "B");
    }
}

/** A sawing trestle with a board across it. */
function trestle(painter: Painter, left: number, bottom: number) {
    painter.line(left + 2, bottom, left + 5, bottom - 7, "B", 2);
    painter.line(left + 11, bottom, left + 8, bottom - 7, "B", 2);
    painter.rect(left, bottom - 9, 13, 2, "n");
    painter.rect(left, bottom - 9, 13, 1, "N");
}

function crystal(painter: Painter, x: number, bottom: number) {
    painter.polygon(
        [
            [x, bottom - 6],
            [x + 3, bottom - 2],
            [x, bottom + 1],
            [x - 3, bottom - 2],
        ],
        "m",
    );
    painter.rect(x - 1, bottom - 4, 1, 2, "M");
}

/** Set out either side of the door of a building seen from front or back. */
const FORECOURTS: Record<string, Yard> = {
    storehouse: ({ painter, middle, front }) => {
        logs(painter, middle - 23, front, 2);
        barrel(painter, middle - 11, front);
        crate(painter, middle + 11, front, 9);
        crate(painter, middle + 13, front - 9, 6);
    },
    "hide-tent": ({ painter, middle, front }) => {
        fire(painter, middle - 16, front);
        dryingRack(painter, middle + 10, front);
    },
    granary: ({ painter, middle, front }) => {
        crate(painter, middle - 21, front, 8);
        painter.ellipse(middle - 17, front - 8, 3.5, 1.5, "Y");
        sack(painter, middle + 12, front - 3);
        sack(painter, middle + 20, front - 2);
        sack(painter, middle + 16, front);
    },
    cottage: ({ painter, middle, front }) => {
        garden(painter, middle - 23, front, 16);
        garden(painter, middle + 7, front, 16);
        bush(painter, middle + 21, front, 4);
    },
    "round-hut": ({ painter, middle, front }) => {
        logs(painter, middle - 23, front, 3);
        pot(painter, middle + 10, front, 4);
        pot(painter, middle + 18, front - 2, 3);
    },
    smithy: ({ painter, middle, front }) => {
        coal(painter, middle - 26, front);
        trough(painter, middle - 19, front);
        anvil(painter, middle + 22, front);
        barrel(painter, middle + 30, front - 1);
    },
    temple: ({ painter, middle, front }) => {
        paving(painter, middle, front, 2);
        brazier(painter, middle - 17, front);
        brazier(painter, middle + 17, front);
    },
    windmill: ({ painter, middle, front }) => {
        millstone(painter, middle - 21, front);
        sack(painter, middle + 14, front - 4);
        sack(painter, middle + 22, front - 3);
        sack(painter, middle + 18, front);
    },
    workshop: ({ painter, middle, front }) => {
        planks(painter, middle - 38, front);
        trestle(painter, middle - 19, front);
        crate(painter, middle + 14, front, 10);
        barrel(painter, middle + 30, front);
    },
    "flux-altar": ({ painter, middle, front }) => {
        stone(painter, middle - 20, front, 8);
        stone(painter, middle + 20, front, 8);
        crystal(painter, middle - 10, front - 1);
        crystal(painter, middle + 10, front - 1);
    },
    shrine: ({ painter, middle, front }) => {
        stone(painter, middle - 12, front, 4);
        pot(painter, middle + 12, front, 2);
    },
};

/** Filling the narrow ground before a building turned side on. */
const YARDS: Record<string, Yard> = {
    storehouse: ({ painter, middle, front }) => {
        crate(painter, middle - 4, front, 9);
        crate(painter, middle - 2, front - 9, 6);
        barrel(painter, middle + 10, front - 2);
        logs(painter, middle - 16, front, 2);
    },
    "hide-tent": ({ painter, middle, front }) => {
        fire(painter, middle - 6, front);
        dryingRack(painter, middle + 3, front);
    },
    granary: ({ painter, middle, front }) => {
        sack(painter, middle + 3, front - 4);
        sack(painter, middle + 11, front - 3);
        sack(painter, middle + 7, front);
        crate(painter, middle - 13, front, 8);
        painter.ellipse(middle - 9, front - 8, 3.5, 1.5, "Y");
    },
    cottage: ({ painter, middle, front }) => {
        bush(painter, middle + 10, front - 4, 5);
        garden(painter, middle - 15, front, 31);
    },
    "round-hut": ({ painter, middle, front }) => {
        logs(painter, middle - 15, front, 3);
        pot(painter, middle + 6, front, 4);
        pot(painter, middle + 13, front - 5, 3);
    },
    smithy: ({ painter, middle, front }) => {
        // The anvil on its stump, with a trough to quench in and the coal heaped by.
        anvil(painter, middle + 1, front);
        trough(painter, middle - 14, front);
        coal(painter, middle + 10, front);
        barrel(painter, middle - 11, front - 13);
    },
    temple: ({ painter, middle, front }) => {
        // A paved way up to the steps, a fire bowl to either side.
        paving(painter, middle, front, 5);
        brazier(painter, middle - 12, front);
        brazier(painter, middle + 12, front);
    },
    windmill: ({ painter, middle, front }) => {
        // A spare millstone and the flour waiting to be fetched.
        millstone(painter, middle - 9, front);
        sack(painter, middle + 5, front - 6);
        sack(painter, middle + 12, front - 5);
        sack(painter, middle + 8, front);
    },
    workshop: ({ painter, middle, front }) => {
        // Sawn planks, a trestle and what has been made.
        planks(painter, middle - 15, front);
        trestle(painter, middle - 13, front - 16);
        crate(painter, middle + 5, front - 2, 10);
        barrel(painter, middle + 10, front - 17);
    },
    "flux-altar": ({ painter, middle, front }) => {
        stone(painter, middle - 11, front, 8);
        stone(painter, middle + 11, front, 8);

        crystal(painter, middle - 3, front - 3);
        crystal(painter, middle + 4, front - 6);
    },
    shrine: ({ painter, middle, front }) => {
        stone(painter, middle - 3, front, 4);
        pot(painter, middle + 4, front, 2);
    },
};

/** How far a building seen from front or back stands behind the edge of its plot. */
export const FORECOURT_LIFT = 8;

/** Raises a building by `lift` pixels and draws a yard in the room that leaves. */
function furnish(frames: KeyGrid[], tiles: number, lift: number, arrange: Yard | undefined): KeyGrid[] {
    return frames.map((frame) => {
        const grid = createGrid(frame.width, frame.height + lift);

        grid.pixels.set(frame.pixels);

        const yard = new Painter(grid.width, grid.height);
        const middle = Math.floor(grid.width / 2);
        const front = grid.height - 3;

        arrange?.({ painter: yard, middle, front });
        yard.outline("k");
        yard.shadow(middle + 2, front, tiles * 8 - 1, 3);

        yard.grid.pixels.forEach((key, index) => {
            // The yard stands in front, but its shadow lies only on open ground.
            if (key && (key !== SHADOW_KEY.charCodeAt(0) || !grid.pixels[index])) {
                grid.pixels[index] = key;
            }
        });

        return grid;
    });
}

/** A building seen from front or back, `tiles` wide, with its things about the door. */
export function withForecourt(id: string, frames: KeyGrid[], tiles: number): KeyGrid[] {
    return furnish(frames, tiles, FORECOURT_LIFT, FORECOURTS[id]);
}

/** Sets a turned building back on a plot `tiles` wide and `deep` tiles deep, behind its yard. */
export function onPlot(id: string, frames: KeyGrid[], tiles: number, deep: number): KeyGrid[] {
    return furnish(frames, tiles, deep * 8 - 9, YARDS[id]);
}
