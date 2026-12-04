import { createRng } from "../../core/rng";
import type { PaletteKey } from "../../content/palette";
import type { KeyGrid } from "../pixels";
import { Painter } from "./painter";

// ───────────────────────── shared parts ─────────────────────────

function stoneBase(painter: Painter, x: number, y: number, width: number, height: number) {
    painter.rect(x, y, width, height, "G");

    for (let row = 0; row < height; row += 3) {
        painter.rect(x, y + row + 2, width, 1, "g");

        for (let column = (row / 3) % 2 === 0 ? 3 : 6; column < width; column += 6) {
            painter.rect(x + column, y + row, 1, 2, "g");
        }

        for (let column = 1; column < width; column += 7) {
            painter.rect(x + column, y + row, 2, 1, "w");
        }
    }
}

/** A gabled roof seen from the front, with rows of overlapping shingles or thatch. */
function gableRoof(
    painter: Painter,
    centerX: number,
    top: number,
    bottom: number,
    halfWidth: number,
    colours: { dark: PaletteKey; mid: PaletteKey; light: PaletteKey },
) {
    const ridge = halfWidth * 0.35;

    painter.polygon(
        [
            [centerX - ridge, top],
            [centerX + ridge, top],
            [centerX + halfWidth, bottom],
            [centerX - halfWidth, bottom],
        ],
        colours.mid,
    );

    for (let y = top + 1; y < bottom; y++) {
        const spread = ridge + ((y - top) / (bottom - top)) * (halfWidth - ridge);
        const row = Math.floor((y - top) / 3);

        for (let x = Math.ceil(centerX - spread); x < centerX + spread; x++) {
            if ((y - top) % 3 === 0) {
                painter.set(x, y, colours.dark);
            } else if ((x + row * 2) % 5 === 0) {
                painter.set(x, y, colours.dark);
            } else if ((y - top) % 3 === 1 && x < centerX) {
                painter.set(x, y, colours.light);
            }
        }
    }

    painter.rect(centerX - ridge - 1, top - 1, ridge * 2 + 2, 2, colours.light);
    painter.rect(centerX - halfWidth, bottom, halfWidth * 2, 2, colours.dark);
}

function litWindow(painter: Painter, x: number, y: number, width = 5, height = 5) {
    painter.rect(x - 1, y - 1, width + 2, height + 2, "b");
    painter.rect(x, y, width, height, "E");
    painter.rect(x, y, width, 2, "Y");
    painter.set(x + 1, y + 1, "q");
    painter.rect(x + Math.floor(width / 2), y, 1, height, "B");
    painter.rect(x - 1, y + height + 1, width + 2, 1, "n");
}

function door(painter: Painter, x: number, bottom: number, width = 7, height = 10) {
    painter.rect(x - 1, bottom - height, width + 2, height, "b");
    painter.ellipse(x + width / 2, bottom - height, width / 2 + 1, 2.5, "b");
    painter.rect(x, bottom - height, width, height, "n");
    painter.ellipse(x + width / 2, bottom - height, width / 2, 1.8, "n");

    for (let plank = 2; plank < width; plank += 3) {
        painter.rect(x + plank, bottom - height, 1, height, "B");
    }

    painter.set(x + width - 2, bottom - Math.floor(height / 2), "Y");
}

function flowerBox(painter: Painter, x: number, y: number, width: number) {
    painter.rect(x, y + 1, width, 2, "B");

    for (let i = 0; i < width; i++) {
        painter.set(x + i, y, i % 2 === 0 ? "v" : "V");

        if (i % 3 === 1) {
            painter.set(x + i, y - 1, i % 2 === 0 ? "7" : "t");
        }
    }
}

/** Adds drifting smoke puffs above a finished building, producing animation frames. */
function withSmoke(base: KeyGrid, chimneyX: number, chimneyY: number, frames = 8): KeyGrid[] {
    return Array.from({ length: frames }, (_, frame) => {
        const painter = new Painter(base.width, base.height);

        painter.grid.pixels.set(base.pixels);

        for (let puff = 0; puff < 3; puff++) {
            const age = (((frame / frames + puff / 3) % 1) + 1) % 1;
            const x = chimneyX + Math.sin(age * 5 + puff) * 1.5 + age * 5;
            const y = chimneyY - age * (chimneyY - 3);
            const radius = 1.2 + age * 2;

            painter.ball(x, y, radius, radius * 0.85, age < 0.6 ? ["w", "w", "W"] : ["G", "w", "w"]);
        }

        return painter.grid;
    });
}

function flame(painter: Painter, x: number, base: number, size: number, phase: number) {
    const sway = Math.sin(phase) * 1.2;
    const lift = Math.cos(phase * 2) * 1;

    painter.polygon(
        [
            [x - size, base],
            [x - size * 0.5 + sway * 0.3, base - size],
            [x + sway, base - size * 2.2 - lift],
            [x + size * 0.6 + sway * 0.3, base - size],
            [x + size, base],
        ],
        "e",
    );
    painter.polygon(
        [
            [x - size * 0.6, base],
            [x + sway * 0.5, base - size * 1.5 - lift],
            [x + size * 0.6, base],
        ],
        "E",
    );
    painter.ellipse(x, base - 1, size * 0.35, size * 0.5, "q");
}

// ───────────────────────── buildings ─────────────────────────

export function campfire(): KeyGrid[] {
    return Array.from({ length: 6 }, (_, frame) => {
        const painter = new Painter(28, 30);
        const phase = (frame / 6) * Math.PI * 2;

        painter.line(7, 22, 20, 26, "B", 3);
        painter.line(20, 22, 7, 26, "n", 3);
        flame(painter, 14, 23, 5, phase);
        flame(painter, 10, 24, 2.5, phase + 2);
        flame(painter, 18, 24, 2.5, phase + 4);

        for (let stone = 0; stone < 9; stone++) {
            const angle = (stone / 9) * Math.PI;

            painter.ball(14 + Math.cos(angle) * 10, 23 + Math.sin(angle) * 4, 2.3, 1.8, ["g", "G", "w"]);
        }

        painter.outline("k");

        // Sparks rise after outlining so they stay bright.
        painter.set(11 + Math.sin(phase) * 3, 9 - (frame % 3) * 2, "Y");
        painter.set(18 - Math.cos(phase) * 2, 11 - ((frame + 1) % 4), "E");
        painter.shadow(15, 25, 13, 4);

        return painter.grid;
    });
}

export function hideTent(): KeyGrid[] {
    const painter = new Painter(38, 38);

    for (const [x, end] of [
        [14, 3],
        [24, 2],
        [19, 1],
    ] as const) {
        painter.line(19, 9, x, end, "B");
    }

    painter.polygon(
        [
            [19, 5],
            [34, 32],
            [4, 32],
        ],
        "N",
    );
    painter.polygon(
        [
            [19, 5],
            [4, 32],
            [12, 32],
        ],
        "s",
    );
    painter.polygon(
        [
            [19, 5],
            [34, 32],
            [27, 32],
        ],
        "n",
    );

    // Painted band and stitched seams.
    painter.polygon(
        [
            [13, 16],
            [25, 16],
            [27, 19],
            [11, 19],
        ],
        "R",
    );

    for (let x = 12; x < 27; x += 3) {
        painter.set(x, 17, "c");
    }

    painter.line(10, 32, 17, 12, "n");
    painter.line(28, 32, 21, 12, "B");

    painter.polygon(
        [
            [19, 19],
            [25, 32],
            [13, 32],
        ],
        "b",
    );
    painter.polygon(
        [
            [19, 19],
            [18, 32],
            [11, 32],
        ],
        "s",
    );
    painter.ellipse(21, 30, 2, 2, "E");
    painter.outline("k");
    painter.shadow(21, 33, 18, 3.5);

    return [painter.grid];
}

export function cottage(): KeyGrid[] {
    const painter = new Painter(48, 52);

    painter.rect(32, 10, 6, 14, "G");
    painter.rect(36, 10, 2, 14, "g");
    painter.rect(31, 9, 8, 2, "w");

    painter.rect(9, 28, 30, 17, "c");
    painter.rect(33, 28, 6, 17, "s");

    for (const x of [9, 22, 37]) {
        painter.rect(x, 28, 2, 17, "B");
    }

    painter.rect(9, 34, 14, 1, "B");
    stoneBase(painter, 8, 43, 32, 4);
    door(painter, 26, 46, 8, 11);
    litWindow(painter, 13, 33, 6, 5);
    flowerBox(painter, 12, 40, 8);
    gableRoof(painter, 24, 13, 29, 20, { dark: "r", mid: "R", light: "t" });
    painter.ball(24, 22, 3.5, 3.5, ["b", "B", "n"]);
    painter.ellipse(24, 22, 2, 2, "Y");
    painter.outline("k");
    painter.ball(7, 45, 4, 3, ["F", "v", "V"]);
    painter.ball(42, 46, 3, 2.5, ["F", "v", "V"]);
    painter.shadow(27, 47, 22, 4);

    return withSmoke(painter.grid, 35, 8);
}

export function roundHut(): KeyGrid[] {
    const painter = new Painter(42, 42);

    painter.rect(9, 23, 24, 13, "n");

    for (let x = 11; x < 33; x += 4) {
        painter.rect(x, 23, 1, 13, "B");
    }

    painter.rect(28, 23, 5, 13, "B");
    door(painter, 17, 36, 7, 9);
    painter.ball(21, 20, 17, 13, ["B", "n", "N", "N", "s"]);
    painter.rect(4, 26, 34, 8, "N");

    for (let x = 4; x < 38; x++) {
        painter.rect(x, 22 + (x % 3), 1, 5, x % 4 === 0 ? "n" : x < 20 ? "s" : "N");
        painter.set(x, 27 + (x % 3), "B");
    }

    for (let y = 11; y < 22; y += 4) {
        painter.line(10 + (21 - y) * 0.5, y, 32 - (21 - y) * 0.5, y, "n");
    }

    door(painter, 17, 37, 7, 7);
    painter.rect(20, 4, 2, 5, "B");
    painter.outline("k");
    painter.shadow(23, 37, 19, 3.5);

    return [painter.grid];
}

export function smithy(): KeyGrid[] {
    const base = new Painter(56, 52);

    base.rect(8, 12, 12, 33, "G");
    stoneBase(base, 8, 12, 12, 33);
    base.rect(6, 10, 16, 3, "w");
    base.ellipse(14, 38, 4.5, 5.5, "b");
    base.ellipse(14, 40, 3.5, 3.5, "e");
    base.ellipse(14, 41, 2.2, 2, "Y");

    base.rect(21, 28, 28, 17, "n");

    for (let y = 31; y < 45; y += 4) {
        base.rect(21, y, 28, 1, "B");
    }

    base.rect(24, 31, 14, 14, "b");
    base.rect(27, 40, 8, 2, "G");
    base.rect(29, 42, 4, 3, "g");
    base.rect(26, 39, 4, 1, "w");
    litWindow(base, 41, 33, 5, 5);
    gableRoof(base, 35, 17, 28, 19, { dark: "k", mid: "g", light: "G" });
    base.rect(22, 30, 2, 15, "b");
    base.rect(38, 30, 2, 15, "b");

    // Water barrel.
    base.ball(49, 42, 4, 5, ["b", "B", "n"]);
    base.ellipse(49, 38, 3.5, 1.3, "u");
    base.outline("k");
    base.shadow(31, 46, 26, 4);

    return withSmoke(base.grid, 13, 8).map((grid, frame) => {
        const painter = new Painter(grid.width, grid.height);

        painter.grid.pixels.set(grid.pixels);
        painter.set(13 + (frame % 3), 39 - (frame % 2), "q");
        painter.set(31 + (frame % 4), 37 - (frame % 3), frame % 2 === 0 ? "Y" : "E");

        return painter.grid;
    });
}

export function temple(): KeyGrid[] {
    const painter = new Painter(58, 54);

    for (let step = 0; step < 3; step++) {
        painter.rect(7 - step * 2, 41 + step * 3, 44 + step * 4, 3, step === 0 ? "w" : "G");
        painter.rect(7 - step * 2, 43 + step * 3, 44 + step * 4, 1, "g");
    }

    painter.rect(10, 24, 38, 17, "K");
    painter.rect(25, 28, 8, 13, "b");
    painter.ellipse(29, 36, 3, 4, "E");
    painter.ellipse(29, 38, 1.5, 2, "q");

    for (const x of [10, 17, 36, 43]) {
        painter.rect(x, 24, 5, 17, "W");
        painter.rect(x + 3, 24, 2, 17, "w");
        painter.rect(x - 1, 24, 7, 2, "c");
        painter.rect(x - 1, 39, 7, 2, "c");
    }

    painter.rect(7, 20, 44, 4, "c");
    painter.rect(7, 23, 44, 1, "s");
    painter.polygon(
        [
            [29, 5],
            [53, 20],
            [5, 20],
        ],
        "t",
    );
    painter.polygon(
        [
            [29, 9],
            [45, 18],
            [13, 18],
        ],
        "c",
    );
    painter.ball(29, 15, 3.2, 3.2, ["e", "E", "Y", "q"]);
    painter.line(29, 5, 5, 20, "R", 2);
    painter.line(29, 5, 53, 20, "r", 2);
    painter.rect(28, 1, 3, 4, "Y");
    painter.outline("k");
    painter.ball(4, 44, 3.5, 5, ["f", "F", "v"]);
    painter.ball(54, 44, 3.5, 5, ["f", "F", "v"]);
    painter.shadow(31, 49, 28, 4);

    return [painter.grid];
}

export function fluxAltar(): KeyGrid[] {
    return Array.from({ length: 8 }, (_, frame) => {
        const painter = new Painter(40, 48);
        const phase = (frame / 8) * Math.PI * 2;
        const hover = Math.round(Math.sin(phase) * 2);

        painter.ellipse(20, 39, 15, 5, "G");
        painter.ellipse(20, 38, 13, 3.8, "w");
        painter.ellipse(20, 38, 8, 2.2, "P");
        painter.rect(15, 31, 10, 7, "G");
        painter.rect(22, 31, 3, 7, "g");
        painter.rect(13, 30, 14, 2, "w");
        painter.polygon(
            [
                [20, 5 + hover],
                [27, 15 + hover],
                [20, 26 + hover],
                [13, 15 + hover],
            ],
            "P",
        );
        painter.polygon(
            [
                [20, 5 + hover],
                [13, 15 + hover],
                [20, 26 + hover],
                [19, 15 + hover],
            ],
            "m",
        );
        painter.polygon(
            [
                [20, 7 + hover],
                [15, 14 + hover],
                [19, 15 + hover],
            ],
            "M",
        );
        painter.set(18, 11 + hover, "W");

        for (const side of [5, 34]) {
            painter.rect(side - 1, 28, 4, 12, "G");
            painter.rect(side + 1, 28, 2, 12, "g");
            painter.set(side, 31, frame % 4 < 2 ? "M" : "m");
        }

        painter.outline("k");

        for (let shard = 0; shard < 3; shard++) {
            const angle = phase + (shard * Math.PI * 2) / 3;
            const x = 20 + Math.cos(angle) * 13;
            const y = 17 + Math.sin(angle) * 6;

            painter.rect(x, y, 2, 3, shard === 0 ? "M" : "m");
        }

        painter.shadow(22, 42, 18, 4);

        return painter.grid;
    });
}

export function windmill(): KeyGrid[] {
    return Array.from({ length: 8 }, (_, frame) => {
        const painter = new Painter(60, 64);

        painter.polygon(
            [
                [23, 26],
                [37, 26],
                [43, 57],
                [17, 57],
            ],
            "c",
        );
        painter.polygon(
            [
                [33, 26],
                [37, 26],
                [43, 57],
                [35, 57],
            ],
            "s",
        );
        stoneBase(painter, 17, 52, 27, 6);
        door(painter, 26, 58, 7, 10);
        litWindow(painter, 27, 38, 5, 4);
        gableRoof(painter, 30, 17, 27, 12, { dark: "r", mid: "R", light: "t" });
        painter.outline("k");

        const hubX = 30;
        const hubY = 27;
        const rotation = (frame / 8) * (Math.PI / 2) + 0.2;
        const sails = new Painter(painter.grid.width, painter.grid.height);

        for (let blade = 0; blade < 4; blade++) {
            const angle = rotation + (blade * Math.PI) / 2;
            const along = { x: Math.cos(angle), y: Math.sin(angle) };
            const across = { x: -along.y, y: along.x };
            const corner = (distance: number, offset: number): [number, number] => [
                hubX + along.x * distance + across.x * offset,
                hubY + along.y * distance + across.y * offset,
            ];

            sails.polygon([corner(7, 0), corner(25, 0), corner(25, 7), corner(7, 7)], "W");

            for (let slat = 10; slat < 25; slat += 5) {
                sails.line(...corner(slat, 0), ...corner(slat, 6), "N");
            }

            sails.line(...corner(0, 0), ...corner(26, 0), "B", 2);
        }

        sails.outline("b");

        for (let index = 0; index < sails.grid.pixels.length; index++) {
            if (sails.grid.pixels[index]) {
                painter.grid.pixels[index] = sails.grid.pixels[index]!;
            }
        }

        painter.ball(hubX, hubY, 3, 3, ["b", "B", "N"]);
        painter.shadow(33, 58, 18, 4);

        return painter.grid;
    });
}

export function workshop(): KeyGrid[] {
    const painter = new Painter(68, 60);

    for (const x of [10, 19]) {
        painter.rect(x, 12, 6, 22, "R");
        painter.rect(x + 4, 12, 2, 22, "r");
        painter.rect(x - 1, 11, 8, 3, "g");
        painter.rect(x, 18, 6, 1, "c");
    }

    painter.rect(6, 32, 54, 20, "R");

    for (let y = 34; y < 52; y += 3) {
        painter.rect(6, y, 54, 1, "r");

        for (let x = y % 2 === 0 ? 9 : 12; x < 60; x += 7) {
            painter.rect(x, y - 2, 1, 2, "r");
        }
    }

    // Saw-tooth roof with skylights.
    for (let bay = 0; bay < 3; bay++) {
        const x = 6 + bay * 18;

        painter.polygon(
            [
                [x, 33],
                [x + 18, 22],
                [x + 18, 33],
            ],
            "g",
        );
        painter.polygon(
            [
                [x, 33],
                [x + 18, 22],
                [x + 18, 25],
                [x + 5, 33],
            ],
            "G",
        );
        painter.rect(x + 14, 26, 3, 6, "Y");
    }

    stoneBase(painter, 5, 49, 56, 4);
    litWindow(painter, 11, 39, 6, 6);
    litWindow(painter, 23, 39, 6, 6);
    litWindow(painter, 49, 39, 6, 6);
    door(painter, 35, 52, 9, 12);
    painter.outline("k");
    painter.ball(63, 49, 4, 4, ["b", "B", "n"]);
    painter.shadow(36, 53, 32, 4.5);

    return withSmoke(painter.grid, 13, 10);
}

export function well(): KeyGrid[] {
    const painter = new Painter(28, 34);

    painter.rect(6, 9, 2, 16, "B");
    painter.rect(20, 9, 2, 16, "b");
    painter.line(14, 12, 14, 20, "s");
    painter.rect(12, 19, 5, 4, "n");
    painter.ellipse(14, 24, 10, 4, "g");
    painter.rect(4, 24, 20, 5, "G");
    painter.ellipse(14, 29, 10, 3, "G");
    painter.ellipse(14, 23.5, 8, 2.6, "o");

    for (let x = 6; x < 23; x += 5) {
        painter.rect(x, 26, 1, 4, "g");
    }

    gableRoof(painter, 14, 3, 11, 12, { dark: "r", mid: "R", light: "t" });
    painter.outline("k");
    painter.shadow(16, 30, 13, 3);

    return [painter.grid];
}

export function woodpile(): KeyGrid[] {
    const painter = new Painter(30, 22);

    for (const [x, y] of [
        [7, 15],
        [15, 15],
        [23, 15],
        [11, 10],
        [19, 10],
        [15, 5],
    ] as const) {
        painter.ball(x, y, 4, 3.6, ["b", "B", "n"]);
        painter.ellipse(x - 0.5, y, 2.4, 2.2, "N");
        painter.set(x - 1, y, "n");
    }

    painter.outline("k");
    painter.shadow(16, 18, 14, 2.5);

    return [painter.grid];
}

export function lantern(): KeyGrid[] {
    return Array.from({ length: 4 }, (_, frame) => {
        const painter = new Painter(14, 28);

        painter.rect(6, 10, 2, 16, "b");
        painter.rect(4, 25, 6, 2, "g");
        painter.rect(4, 4, 6, 6, "E");
        painter.rect(5, 5, 4, 4, "Y");
        painter.set(6, frame % 2 === 0 ? 6 : 7, "q");
        painter.rect(3, 2, 8, 2, "K");
        painter.rect(4, 10, 6, 1, "K");
        painter.outline("k");
        painter.shadow(8, 26, 5, 1.5);

        return painter.grid;
    });
}

export function cropPlot(): KeyGrid[] {
    return Array.from({ length: 4 }, (_, frame) => {
        const painter = new Painter(66, 40);
        const rng = createRng(77);

        painter.ellipse(33, 22, 31, 16, "B");
        painter.rect(5, 9, 56, 26, "B");

        // Rows of wheat, back to front, swaying in the wind.
        for (let row = 0; row < 5; row++) {
            const y = 12 + row * 6;

            painter.rect(6, y + 1, 54, 1, "b");

            for (let x = 7; x < 59; x += 3) {
                const sway = Math.round(Math.sin((frame / 4) * Math.PI * 2 + x * 0.25 + row) * 0.8);
                const height = rng.int(4, 6);
                const baseX = x + rng.int(0, 1);

                painter.line(baseX, y, baseX + sway, y - height + 2, "N");
                painter.rect(baseX + sway - 1, y - height, 2, 3, rng.chance(0.3) ? "4" : "E");
                painter.set(baseX + sway - 1, y - height, "Y");
            }
        }

        painter.outline("b");

        for (const x of [3, 61]) {
            painter.rect(x, 30, 2, 7, "n");
            painter.rect(x, 30, 2, 1, "s");
        }

        return painter.grid;
    });
}
