import type { PaletteKey } from "../../content/palette";
import { DRAWN } from "../../content/placesDrawn";
import type { SiteKind } from "../../settlement/sites";
import { parseGrid, type KeyGrid } from "../pixels";
import { Painter } from "./painter";

/** What the country about an old place is like, which decides how weathered and overgrown it looks. */
export type Look = "temperate" | "arid" | "cold" | "wet";

export const LOOKS: Look[] = ["temperate", "arid", "cold", "wet"];

interface Style {
    /** Stone, from its lit edge to its shadow. */
    hi: PaletteKey;
    mid: PaletteKey;
    low: PaletteKey;
    shade: PaletteKey;
    /** The darker stone of mortar lines and cracks. */
    seam: PaletteKey;
    /** The rise of a mound, dark to light. */
    mound: readonly PaletteKey[];
}

const STYLES: Record<Look, Style> = {
    temperate: { hi: "s", mid: "N", low: "n", shade: "B", seam: "n", mound: ["f", "F", "v", "V"] },
    arid: { hi: "c", mid: "s", low: "N", shade: "n", seam: "N", mound: ["B", "n", "N", "s"] },
    cold: { hi: "W", mid: "w", low: "G", shade: "g", seam: "G", mound: ["g", "G", "w", "W"] },
    wet: { hi: "w", mid: "G", low: "g", shade: "K", seam: "g", mound: ["f", "F", "v", "y"] },
};

/** A block of old stone: lit on its upper left, shaded on its lower right, laid in courses and cracked here and there. */
function block(painter: Painter, look: Look, x: number, y: number, width: number, height: number) {
    const style = STYLES[look];

    painter.rect(x, y, width, height, style.mid);
    painter.rect(x, y, width, 1, style.hi);
    painter.rect(x, y, 1, height, style.hi);
    painter.rect(x + width - 2, y + 1, 2, height - 1, style.low);
    painter.rect(x, y + height - 2, width, 2, style.low);
    painter.rect(x + width - 1, y + 1, 1, height - 1, style.shade);
    painter.rect(x, y + height - 1, width, 1, style.shade);

    // Courses of stones, each row offset from the one above.
    for (let row = 4; row < height - 2; row += 4) {
        painter.rect(x + 1, y + row, width - 3, 1, style.seam);

        for (let joint = ((row / 4) % 2) * 3 + 3; joint < width - 3; joint += 6) {
            painter.rect(x + joint, y + row - 3, 1, 3, style.seam);
        }
    }

    // A crack, and a chipped corner.
    if (height > 8 && width > 5) {
        painter.set(x + 2, y + Math.floor(height / 2), style.shade);
        painter.set(x + 3, y + Math.floor(height / 2) + 1, style.shade);
    }
}

/** What grows about the foot of old stonework, by country: leafy bushes, dry scrub, snow, or lush ferns and flowers. */
function growth(painter: Painter, look: Look, x: number, y: number, size = 1) {
    if (look === "arid") {
        painter.ball(x, y + 1, 6 * size, 2.4 * size, ["n", "N", "s", "c"]);
        painter.line(x - 2, y, x - 4, y - 3 * size, "n");
        painter.line(x, y, x, y - 4 * size, "B");
        painter.line(x + 2, y, x + 4, y - 3 * size, "n");
        painter.set(x, y - 4 * size, "y");
        painter.set(x - 4, y - 3 * size, "N");
    } else if (look === "cold") {
        painter.ball(x, y + 1, 6 * size, 3 * size, ["z", "w", "W", "W"]);
        painter.ball(x - 3 * size, y, 3 * size, 2 * size, ["w", "W", "W"]);
        painter.polygon(
            [
                [x + 2 * size, y - 1],
                [x + 4 * size, y - 6 * size],
                [x + 6 * size, y - 1],
            ],
            "F",
        );
        painter.polygon(
            [
                [x + 3 * size, y - 4 * size],
                [x + 4 * size, y - 6 * size],
                [x + 5 * size, y - 4 * size],
            ],
            "W",
        );
    } else if (look === "wet") {
        painter.ball(x, y, 5 * size, 3.6 * size, ["f", "F", "v", "V"]);
        painter.ball(x - 3 * size, y + 1, 3.6 * size, 2.8 * size, ["F", "v", "V", "l"]);

        for (const lean of [-4, 0, 4]) {
            painter.line(x + lean, y, x + lean * 1.4, y - 6 * size, "V");
            painter.line(x + lean + 1, y - 1, x + lean * 1.4 + 3, y - 5 * size, "y");
        }

        painter.set(x - 2, y - 2, "R");
        painter.set(x + 3, y - 1, "Y");
        painter.set(x + 5, y - 3 * size, "R");
    } else {
        painter.ball(x, y, 5 * size, 3.6 * size, ["f", "F", "v", "V"]);
        painter.ball(x - 3 * size, y + 1, 3.4 * size, 2.6 * size, ["F", "v", "V", "y"]);
        painter.set(x + 1, y - 2 * size, "y");
        painter.set(x - 3, y - 1, "6");
        painter.set(x + 3, y, "Y");
    }
}

/** What clings to the top and sides of the stone itself: moss, vines, snow caps, sand drifts. */
function weather(painter: Painter, look: Look, x: number, y: number, width: number, drop = 5) {
    if (look === "cold") {
        painter.rect(x - 1, y - 1, width + 2, 2, "W");
        painter.rect(x, y + 1, width, 1, "w");

        for (let i = 1; i < width; i += 3) {
            painter.rect(x + i, y + 2, 1, 1 + (i % 2), "W");
        }
    } else if (look === "wet") {
        painter.rect(x, y, width, 1, "V");

        for (let i = 0; i < width; i += 2) {
            painter.rect(x + i, y + 1, 1, 1 + ((i * 7) % drop), i % 4 === 0 ? "v" : "V");
        }
    } else if (look === "temperate") {
        for (let i = 1; i < width; i += 3) {
            painter.set(x + i, y, "v");
            painter.set(x + i + 1, y, "V");
        }
    } else {
        for (let i = 0; i < width; i += 4) {
            painter.set(x + i, y, "c");
        }
    }
}

/** The ground each place sits on, as a low soft rise round its foot. */
function footing(painter: Painter, look: Look, width: number) {
    const ramp: readonly PaletteKey[] =
        look === "arid"
            ? ["n", "N", "s"]
            : look === "cold"
              ? ["w", "W", "W"]
              : look === "wet"
                ? ["F", "v", "V"]
                : ["F", "v", "V"];

    painter.ball(width / 2, 44, width / 2 - 1, 3.4, ramp);
}

function ruin(painter: Painter, look: Look) {
    const style = STYLES[look];

    footing(painter, look, 54);
    // A tall column with its capital, fluted down the shaft.
    block(painter, look, 8, 14, 8, 30);
    painter.rect(6, 10, 12, 5, style.hi);
    painter.rect(6, 13, 12, 2, style.low);
    painter.rect(7, 10, 10, 1, style.hi);

    for (const flute of [10, 12, 14]) {
        painter.rect(flute, 17, 1, 25, style.seam);
    }

    painter.rect(6, 43, 12, 3, style.low);
    weather(painter, look, 6, 10, 12);

    // A short broken block, and a second column snapped off at a slant.
    block(painter, look, 22, 30, 9, 14);
    painter.rect(21, 29, 11, 2, style.hi);
    weather(painter, look, 21, 29, 11, 3);

    block(painter, look, 35, 18, 8, 26);
    painter.polygon(
        [
            [34, 19],
            [43, 19],
            [43, 15],
            [39, 11],
            [34, 16],
        ],
        style.mid,
    );
    painter.line(34, 16, 39, 11, style.hi);
    painter.line(39, 11, 43, 15, style.low);
    painter.rect(33, 43, 12, 3, style.low);

    // A fallen drum, its end showing, and rubble before it all.
    painter.ball(15, 45, 6, 3, [style.shade, style.low, style.mid, style.hi]);
    painter.ellipse(10, 45, 1.5, 2.4, style.shade);
    painter.rect(26, 44, 7, 3, style.mid);
    painter.rect(26, 44, 7, 1, style.hi);
    painter.rect(45, 38, 6, 8, style.mid);
    painter.rect(45, 38, 6, 1, style.hi);
    painter.rect(49, 39, 2, 7, style.low);
    painter.rect(38, 46, 6, 2, style.low);

    growth(painter, look, 5, 46);
    growth(painter, look, 49, 47, 0.9);
    growth(painter, look, 28, 48, 0.7);
}

function barrow(painter: Painter, look: Look) {
    const style = STYLES[look];

    painter.ball(28, 36, 25, 15, style.mound);

    // Tufts and flowers over the mound.
    for (const [x, y] of [
        [14, 30],
        [22, 24],
        [34, 25],
        [42, 31],
        [28, 22],
    ] as const) {
        growth(painter, look, x, y, 0.45);
    }

    // The doorway: jambs, a lintel with a mark cut into it, and the dark within.
    block(painter, look, 18, 28, 20, 16);
    painter.rect(21, 31, 14, 13, "k");
    painter.rect(15, 24, 26, 5, style.hi);
    painter.rect(15, 27, 26, 2, style.low);
    painter.rect(17, 25, 22, 1, style.mid);
    painter.rect(27, 25, 2, 3, style.shade);
    painter.rect(26, 26, 4, 1, style.shade);
    painter.set(25, 38, "M");
    painter.set(31, 38, "M");
    painter.set(25, 37, "m");
    painter.set(31, 37, "m");

    // Standing stones either side, and a heap of cairn stones.
    block(painter, look, 7, 30, 6, 16);
    painter.polygon(
        [
            [7, 30],
            [10, 26],
            [13, 30],
        ],
        style.mid,
    );
    block(painter, look, 43, 32, 6, 14);
    painter.polygon(
        [
            [43, 32],
            [46, 28],
            [49, 32],
        ],
        style.mid,
    );
    painter.ball(24, 46, 4, 2, [style.shade, style.low, style.mid]);
    weather(painter, look, 15, 24, 26, 3);
    growth(painter, look, 6, 46);
    growth(painter, look, 50, 47, 0.9);
}

function city(painter: Painter, look: Look) {
    const style = STYLES[look];

    footing(painter, look, 56);
    // The wall, broken off in places.
    block(painter, look, 4, 26, 48, 19);
    painter.rect(4, 25, 48, 2, style.hi);

    // Towers: a tall central one, the others shorter, each with rounded crenels and a slit window.
    for (const [x, height, width] of [
        [3, 16, 9],
        [19, 26, 10],
        [35, 18, 9],
        [46, 13, 7],
    ] as const) {
        block(painter, look, x, 28 - height, width, height);
        painter.rect(x - 1, 26 - height, width + 2, 3, style.hi);
        painter.rect(x - 1, 28 - height, width + 2, 1, style.low);

        for (let notch = x - 1; notch < x + width; notch += 3) {
            painter.rect(notch, 22 - height, 2, 4, style.hi);
            painter.rect(notch, 22 - height, 2, 1, style.mid);
            painter.set(notch + 1, 25 - height, style.low);
        }

        painter.rect(x + Math.floor(width / 2) - 1, 32 - height, 2, 4, "k");
        weather(painter, look, x - 1, 22 - height, width + 2, 3);
    }

    // A pennant on the tallest tower, torn.
    painter.line(24, 0, 24, 4, style.shade);
    painter.polygon(
        [
            [25, 0],
            [31, 2],
            [25, 4],
        ],
        look === "cold" ? "z" : "R",
    );

    // The gate: an arch with the stumps of a portcullis, one corner fallen in.
    painter.rect(13, 32, 11, 13, "k");
    painter.ball(18.5, 32, 5.5, 4, ["k", "k", "k"]);
    painter.rect(12, 30, 13, 2, style.hi);
    painter.rect(12, 31, 1, 14, style.hi);
    painter.rect(24, 31, 1, 14, style.low);

    for (const bar of [15, 18, 21]) {
        painter.rect(bar, 33, 1, 5, style.shade);
    }

    block(painter, look, 3, 40, 8, 6);
    block(painter, look, 42, 41, 7, 5);
    growth(painter, look, 7, 46);
    growth(painter, look, 49, 47, 0.9);
    growth(painter, look, 31, 47, 0.7);
}

function vault(painter: Painter, look: Look) {
    const style = STYLES[look];

    painter.ball(28, 40, 26, 9, style.mound);
    // The slab: dark metal with a light edge, rivets, two door leaves and a seam of light.
    painter.rect(13, 12, 30, 32, "K");
    painter.rect(13, 12, 30, 2, "G");
    painter.rect(13, 12, 2, 32, "g");
    painter.rect(41, 14, 2, 30, "k");
    painter.rect(13, 42, 30, 2, "k");

    for (const [x, y] of [
        [16, 16],
        [39, 16],
        [16, 40],
        [39, 40],
    ] as const) {
        painter.rect(x, y, 2, 2, "G");
    }

    painter.rect(18, 18, 20, 24, "g");
    painter.rect(18, 18, 20, 1, "G");
    painter.rect(27, 18, 2, 24, "k");

    for (const x of [22, 33]) {
        painter.rect(x, 26, 1, 8, "M");
        painter.set(x, 25, "m");
        painter.set(x, 34, "m");
    }

    // A gem set above the door, glowing.
    painter.polygon(
        [
            [28, 8],
            [31, 12],
            [28, 16],
            [25, 12],
        ],
        "m",
    );
    painter.polygon(
        [
            [28, 9],
            [30, 12],
            [28, 14],
            [26, 12],
        ],
        "M",
    );
    painter.set(27, 11, "W");
    weather(painter, look, 13, 12, 30, 5);
    growth(painter, look, 7, 44);
    growth(painter, look, 49, 45, 0.9);
    growth(painter, look, 28, 47, 0.6);
}

function camp(painter: Painter, look: Look) {
    const style = STYLES[look];
    const cloth: readonly PaletteKey[] =
        look === "cold" ? ["G", "w", "W"] : look === "arid" ? ["N", "s", "c"] : ["n", "N", "s"];

    footing(painter, look, 52);
    painter.polygon(
        [
            [6, 44],
            [22, 18],
            [34, 44],
        ],
        cloth[1]!,
    );
    painter.polygon(
        [
            [22, 18],
            [38, 38],
            [34, 44],
        ],
        cloth[0]!,
    );
    painter.polygon(
        [
            [22, 18],
            [14, 40],
            [6, 44],
        ],
        cloth[2]!,
    );
    painter.rect(19, 36, 7, 8, "k");
    painter.line(22, 18, 19, 8, "B", 2);

    if (look === "cold") {
        painter.polygon(
            [
                [22, 18],
                [17, 28],
                [28, 28],
            ],
            "W",
        );
    }

    // A crate, a barrel, a dead fire and a rack of poles.
    block(painter, look, 38, 34, 10, 10);
    painter.rect(38, 38, 10, 1, "B");
    painter.ball(10, 46, 5, 2.4, ["k", "K", "g"]);
    painter.set(8, 45, "t");
    painter.line(44, 28, 54, 42, "B", 2);
    painter.line(40, 30, 50, 44, "b", 1);
    // A rolled bed and a few logs by the cold fire.
    painter.ellipse(31, 46, 4, 2, "R");
    painter.ellipse(31, 45, 3, 1, "t");
    painter.rect(10, 47, 7, 2, "B");
    painter.rect(10, 47, 7, 1, "n");
    painter.rect(12, 49, 7, 2, "b");
    growth(painter, look, 5, 47, 0.8);
    growth(painter, look, 49, 47, 0.8);
    void style;
}

function stones(painter: Painter, country: Look) {
    // Standing stones are grey rock whatever the country; only what grows about them changes.
    const look: Look = country === "cold" ? "cold" : "wet";

    footing(painter, country, 54);

    for (const [x, y, height, width] of [
        [8, 38, 16, 7],
        [20, 30, 20, 8],
        [34, 31, 19, 8],
        [45, 40, 15, 7],
        [27, 46, 12, 8],
        [13, 47, 10, 6],
    ] as const) {
        block(painter, look, x, y - height + 6, width, height);
        painter.polygon(
            [
                [x, y - height + 6],
                [x + width / 2, y - height + 1],
                [x + width, y - height + 6],
            ],
            STYLES[look].mid,
        );
        weather(painter, look, x, y - height + 4, width, 3);

        // A rune cut into each face.
        painter.set(x + 2, y - 3, "U");
        painter.set(x + 3, y - 4, "i");
        painter.set(x + 3, y - 2, "U");
    }

    growth(painter, country, 6, 47, 0.8);
    growth(painter, country, 50, 48, 0.8);
}

function grove(painter: Painter, look: Look) {
    footing(painter, look, 54);

    // Beds in rows gone wild, behind a low wall.
    for (let i = 0; i < 6; i++) {
        const x = 6 + i * 8;
        const y = 34 + (i % 2) * 3;

        if (look === "arid") {
            painter.line(x, y, x, y - 12, "F");
            painter.line(x - 3, y - 6, x, y - 8, "F");
            painter.line(x + 3, y - 4, x, y - 6, "F");
            painter.set(x, y - 12, "m");
        } else if (look === "cold") {
            // Frost-killed stems under caps of snow, with ice hung on them.
            painter.line(x, y, x, y - 9, "B");
            painter.line(x - 3, y - 4, x, y - 7, "b");
            painter.line(x + 3, y - 5, x, y - 8, "b");
            painter.ball(x, y - 10, 3.6, 2.4, ["w", "W", "W"]);
            painter.ball(x - 3, y - 5, 2.2, 1.6, ["w", "W"]);
            painter.set(x + 3, y - 6, "z");
            painter.set(x - 1, y - 2, "U");
        } else {
            painter.ball(x, y - 5, 5, 6, ["F", "v", "V", "y"]);
            painter.set(x - 2, y - 7, i % 3 ? "R" : "Y");
            painter.set(x + 2, y - 4, i % 2 ? "7" : "E");
            painter.set(x, y - 9, look === "wet" ? "R" : "l");
        }
    }

    painter.rect(4, 42, 46, 3, "B");
    painter.rect(4, 42, 46, 1, "n");
    painter.rect(4, 36, 3, 9, "n");
    painter.rect(47, 36, 3, 9, "n");
    painter.rect(4, 36, 1, 9, "N");
    growth(painter, look, 52, 47, 0.7);
}

/** The place as painted from shapes: what is shown where there is no drawn picture, and what those are made from. */
export function paintedPlace(kind: SiteKind, look: Look = "temperate"): KeyGrid {
    const painter = new Painter(56, 50, 4);

    ({ ruin, barrow, city, vault, camp, stones, grove })[kind](painter, look);

    painter.outline("k");
    painter.shadow(28, 46, 25, 3);

    return painter.grid;
}

/** What stands at each kind of old place, as it looks in each kind of country. */
export function placeGrid(kind: SiteKind, look: Look = "temperate"): KeyGrid {
    const name = `${kind}:${look}`;
    const rows = DRAWN[name];

    return rows ? parseGrid(rows, name) : paintedPlace(kind, look);
}
