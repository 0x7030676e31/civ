import type { PaletteKey } from "../../content/palette";
import { createRng, hash01 } from "../../core/rng";
import type { BreedId, GrowthKind } from "../../game/greatBeasts";
import { createGrid, type KeyGrid } from "../pixels";
import { eyeIn } from "../beastEyes";
import { animalAnimations, naturalAnimations } from "./animals";
import { Painter } from "./painter";

/*
 * The great beasts. Each is the plain animal with its own eye lit and something
 * grown out of it, laid onto every frame so that it moves as the animal does.
 */

const blank = (like: KeyGrid) => createGrid(like.width, like.height);

function layer(like: KeyGrid, draw: (painter: Painter) => void, rim: PaletteKey | null = null): KeyGrid {
    const painter = new Painter(like.width, like.height);

    draw(painter);

    if (rim) {
        painter.outline(rim);
    }

    return painter.grid;
}

function lay(onto: KeyGrid, top: KeyGrid) {
    top.pixels.forEach((key, index) => {
        if (key) {
            onto.pixels[index] = key;
        }
    });
}

/** Room around a frame, keeping its foot where it was. */
function grow(grid: KeyGrid, side: number, top: number): KeyGrid {
    const out = createGrid(grid.width + side * 2, grid.height + top);

    for (let y = 0; y < grid.height; y++) {
        for (let x = 0; x < grid.width; x++) {
            out.pixels[(y + top) * out.width + x + side] = grid.pixels[y * grid.width + x]!;
        }
    }

    return out;
}

const SHADOW = "o".charCodeAt(0);

function solid(grid: KeyGrid, x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= grid.width || y >= grid.height) {
        return false;
    }

    const key = grid.pixels[y * grid.width + x]!;

    return key !== 0 && key !== SHADOW;
}

/** The first solid row of a column: the line of the back. */
function ridgeOf(grid: KeyGrid) {
    return (x: number) => {
        let y = 0;

        while (y < grid.height && !solid(grid, x, y)) {
            y++;
        }

        return y;
    };
}

// ───────────────────────── mammoths ─────────────────────────

/** The back runs from the rump to behind the brow. */
const FROM = 24;
const TO = 52;

/** A mantle of moss lying along the back and hanging down the flank in the rhythm of the fur. */
function mantle(beast: KeyGrid, thick: number, seed: number): KeyGrid {
    const ridge = ridgeOf(beast);
    const swellAt = (x: number) => Math.sin(((x - FROM) / (TO - FROM)) * Math.PI);
    const moss = layer(beast, (p) => {
        for (let x = FROM; x <= TO; x++) {
            const swell = swellAt(x);
            const top = ridge(x) + 1;
            const up = Math.round(swell * thick * 0.55 + hash01(x >> 1, 1, seed));
            const down = Math.round(
                2 + swell * (thick + 1) + Math.sin(x * 1.1) * 1.6 + hash01(x, 2, seed) * 2,
            );

            for (let y = top - up; y <= top + down; y++) {
                const depth = (y - (top - up)) / (up + down + 1);

                p.set(x, y, depth < 0.18 ? "V" : depth < 0.55 ? "v" : "F");
            }

            if (x % 3 === 0) {
                p.rect(x, top + down + 1, 1, 1 + Math.floor(hash01(x, 3, seed) * (2 + swell * 3)), "F");
            }
        }

        // Cushions along the top, lit from the left, and flecks within.
        for (let x = FROM + 2; x < TO - 1; x += 4) {
            const swell = swellAt(x);

            p.ball(x, ridge(x) - Math.round(swell * thick * 0.4) + 1, 2.6 + swell, 2 + swell * 0.6, [
                "F",
                "v",
                "V",
                "y",
            ]);
        }

        for (let i = 0; i < 40; i++) {
            const x = FROM + 1 + Math.floor(hash01(i, 5, seed) * (TO - FROM - 2));
            const y = ridge(x) + 1 + Math.floor(hash01(i, 6, seed) * (thick + 2));

            if (p.isFilled(x, y)) {
                p.set(x, y, hash01(i, 7, seed) > 0.5 ? "y" : "f");
            }
        }
    });
    // A shadow where the moss ends keeps it lying on the fur instead of floating over it.
    const edge = blank(beast);

    moss.pixels.forEach((key, index) => {
        if (!key) {
            return;
        }

        const x = index % beast.width;
        const y = Math.floor(index / beast.width);

        if (!moss.pixels[index + beast.width] && solid(beast, x, y + 1)) {
            edge.pixels[index + beast.width] = "b".charCodeAt(0);
        }

        if (!solid(beast, x, y)) {
            for (const [dx, dy] of [
                [0, -1],
                [-1, 0],
                [1, 0],
            ] as const) {
                const at = index + dx + dy * beast.width;

                if (!moss.pixels[at] && !solid(beast, x + dx, y + dy)) {
                    edge.pixels[at] = "k".charCodeAt(0);
                }
            }
        }
    });
    lay(moss, edge);

    return moss;
}

function toadstool(p: Painter, x: number, y: number) {
    p.rect(x, y - 1, 1, 2, "c");
    p.rect(x - 1, y - 3, 3, 2, "R");
    p.set(x, y - 3, "W");
}

/** A small flower head: two petals of light over one in shade. */
function flower(p: Painter, x: number, y: number, key: PaletteKey) {
    p.rect(x, y, 2, 1, key);
    p.set(x, y + 1, key === "W" ? "w" : "6");
    p.set(x + 1, y + 1, "Y");
}

function mossback(frame: KeyGrid) {
    const ridge = ridgeOf(frame);
    const body = { ...frame, pixels: frame.pixels.slice() };

    lay(frame, mantle(body, 7, 5));

    // Fern fronds arch up out of the coat.
    for (const [x, height, lean] of [
        [29, 7, -1],
        [40, 10, 0],
        [48, 7, 1],
    ] as const) {
        const y = ridge(x) - 1;

        lay(
            frame,
            layer(
                frame,
                (p) => {
                    for (const [dx, dy] of [
                        [-6, -height + 4],
                        [-3, -height],
                        [lean, -height - 2],
                        [4, -height + 1],
                        [6, -height + 5],
                    ] as const) {
                        const mid = [x + dx * 0.45, y + dy * 0.85] as const;

                        p.line(x, y, mid[0], mid[1], "v");
                        p.line(mid[0], mid[1], x + dx, y + dy, "V");
                        p.set(x + dx, y + dy, "l");
                        p.set(mid[0] + 1, mid[1] + 1, "y");
                    }
                },
                "f",
            ),
        );
    }

    lay(frame, mantle(body, 4, 5));

    const back = ridgeOf(body);

    lay(
        frame,
        layer(frame, (p) => {
            toadstool(p, 35, back(35));
            toadstool(p, 38, back(38) + 2);
            toadstool(p, 45, back(45) + 1);

            for (const [x, depth, key] of [
                [27, 3, "7"],
                [32, 6, "W"],
                [42, 3, "7"],
                [49, 5, "W"],
                [39, 8, "7"],
            ] as const) {
                flower(p, x, back(x) + depth, key);
            }
        }),
    );
}

/** A little pine in the manner of the forests, its foot meant to be buried. */
function sprig(like: KeyGrid, x: number, foot: number, height: number, edge: "k" | "f" = "k"): KeyGrid {
    return layer(
        like,
        (p) => {
            p.rect(x - 1, foot - 3, 2, 6, "B");

            const tiers = height > 14 ? 4 : 3;
            const step = (height - 2) / tiers;

            for (let tier = tiers - 1; tier >= 0; tier--) {
                const top = foot - height + tier * step * 0.9;
                const half = 1.8 + tier * (height > 14 ? 1.35 : 1.2);
                const bottom = top + step + 2;

                p.polygon(
                    [
                        [x, top - 1],
                        [x + half, bottom],
                        [x - half, bottom],
                    ],
                    "F",
                );
                p.polygon(
                    [
                        [x, top - 1],
                        [x - half, bottom],
                        [x - half * 0.25, bottom - 1],
                    ],
                    "v",
                );
                p.polygon(
                    [
                        [x, top + 1],
                        [x + half, bottom],
                        [x + half * 0.4, bottom],
                    ],
                    "f",
                );
                p.line(x - half + 1.5, bottom - 1.5, x - 1, top + 1.5, "V");
            }
        },
        edge,
    );
}

function pineRidge(frame: KeyGrid) {
    const body = { ...frame, pixels: frame.pixels.slice() };
    const ridge = ridgeOf(body);

    lay(frame, mantle(body, 5, 11));

    // Furthest first, so the nearer pines stand before them.
    for (const [x, sink, height] of [
        [30, 2, 13],
        [49, 2, 12],
        [44, 2, 18],
        [36, 3, 24],
    ] as const) {
        lay(frame, sprig(frame, x, ridge(x) + sink, height));
        lay(
            frame,
            layer(frame, (p) => {
                p.ball(x - 2, ridge(x) + sink + 1, 3, 2, ["F", "v", "V"]);
                p.ball(x + 2, ridge(x) + sink + 2, 2.6, 1.8, ["F", "v", "V"]);
            }),
        );
    }

    lay(
        frame,
        layer(frame, (p) => {
            for (const [x, depth] of [
                [33, 6],
                [42, 6],
                [26, 5],
            ] as const) {
                toadstool(p, x, ridge(x) + depth);
            }

            flower(p, 48, ridge(48) + 6, "W");
        }),
    );
}

/** Leaves in overlapping clumps, as the oaks have them. */
function clumps(p: Painter, cx: number, cy: number, sx: number, sy: number, seed: number) {
    const rng = createRng(seed);
    const list = Array.from({ length: 10 }, (_, i) => {
        const angle = (i / 10) * Math.PI * 2 + rng.range(-0.3, 0.3);
        const away = i ? rng.range(0.55, 1) : 0;

        return {
            x: cx + Math.cos(angle) * sx * away,
            y: cy + Math.sin(angle) * sy * away,
            r: rng.range(3.2, 4.6),
        };
    });

    p.ellipse(cx, cy, sx + 1, sy + 1, "F");

    for (const { x, y, r } of list.sort((a, b) => a.y - b.y)) {
        p.ball(x, y + 1, r, r * 0.85, ["f", "F", "F"]);
        p.ball(x, y, r - 0.4, r * 0.8, ["F", "v", "V", "y"]);
    }

    for (let i = 0; i < 9; i++) {
        const x = Math.round(cx + rng.range(-sx, sx * 0.4));
        const y = Math.round(cy + rng.range(-sy - 1, 0));

        if (p.isFilled(x, y)) {
            p.set(x, y, "y");
            p.set(x + 1, y, "y");
        }
    }
}

function oldOak(frame: KeyGrid) {
    const body = { ...frame, pixels: frame.pixels.slice() };
    const ridge = ridgeOf(body);
    const x = 37;
    const y = ridge(x);

    lay(frame, mantle(body, 5, 23));
    // A short, thick trunk twisting up out of the moss into a low, broad crown.
    lay(
        frame,
        layer(
            frame,
            (p) => {
                p.polygon(
                    [
                        [x - 5, y + 4],
                        [x - 2, y - 2],
                        [x - 5, y - 9],
                        [x - 1, y - 9],
                        [x + 1, y - 5],
                        [x + 4, y - 10],
                        [x + 7, y - 8],
                        [x + 3, y - 2],
                        [x + 7, y + 4],
                    ],
                    "B",
                );
                p.line(x - 2, y + 2, x, y - 5, "n");
                p.line(x + 4, y + 2, x + 2, y - 2, "b");
            },
            "k",
        ),
    );
    lay(
        frame,
        layer(
            frame,
            (p) => {
                clumps(p, x - 4, y - 13, 13, 6, 41);
                clumps(p, x + 9, y - 11, 6, 4, 8);
                clumps(p, x - 1, y - 17, 7, 4, 19);
            },
            "f",
        ),
    );
    // Roots take hold down both flanks, and creepers hang from the crown.
    lay(
        frame,
        layer(frame, (p) => {
            const root = (points: [number, number][]) =>
                points.slice(1).forEach(([toX, toY], i) => {
                    const [fromX, fromY] = points[i]!;

                    p.line(fromX + 1, fromY, toX + 1, toY, "b");
                    p.line(fromX, fromY, toX, toY, "B");
                });

            root([
                [x - 4, y + 3],
                [x - 7, y + 7],
                [x - 7, y + 12],
                [x - 9, y + 16],
            ]);
            root([
                [x + 5, y + 3],
                [x + 8, y + 8],
                [x + 7, y + 13],
            ]);

            for (const [vineX, vineY, length] of [
                [x - 15, y - 10, 9],
                [x - 10, y - 8, 5],
                [x + 11, y - 8, 7],
            ] as const) {
                p.line(vineX, vineY, vineX, vineY + length, "F");
                p.set(vineX - 1, vineY + length - 3, "V");
                p.set(vineX + 1, vineY + length - 1, "y");
                p.set(vineX, vineY + length + 1, "y");
            }
        }),
    );

    const crest = ridgeOf(body);

    lay(
        frame,
        layer(frame, (p) => {
            p.ball(x - 5, y + 4, 4, 2.4, ["F", "v", "V"]);
            p.ball(x + 6, y + 4, 3.4, 2.2, ["F", "v", "V"]);
            toadstool(p, x + 11, crest(x + 11) + 2);
            flower(p, x - 11, crest(x - 11) + 3, "7");
        }),
    );
}

// ───────────────────────── stags ─────────────────────────

/** Pale bone and a dark hide. */
const HIDE: Partial<Record<string, PaletteKey>> = { s: "w", B: "k", n: "K", N: "g", c: "w" };

function darken(grid: KeyGrid): KeyGrid {
    return remapped(grid, HIDE);
}

function remapped(grid: KeyGrid, keys: Partial<Record<string, PaletteKey>>): KeyGrid {
    return {
        ...grid,
        pixels: grid.pixels.map((code) => keys[String.fromCharCode(code)]?.charCodeAt(0) ?? code),
    };
}

/** What the lit parts of a stag's antlers turn to once it is dead: ash, and withered skins. */
const SPENT: Partial<Record<string, Partial<Record<string, PaletteKey>>>> = {
    burntip: { e: "K", E: "g", Y: "g", q: "w" },
    lanternfruit: { e: "B", E: "n", Y: "N", q: "s" },
};

type At = (x: number, y: number) => [number, number];

/** The wide antlers all three carry. */
function antlers(frame: KeyGrid, at: At) {
    lay(
        frame,
        layer(
            frame,
            (p) => {
                const branch = (x1: number, y1: number, x2: number, y2: number) =>
                    p.line(...at(x1, y1), ...at(x2, y2), "w", 2);

                branch(45, 30, 37, 20);
                branch(37, 20, 30, 19);
                branch(37, 20, 37, 15);
                branch(49, 29, 54, 18);
                branch(54, 18, 61, 18);
                branch(54, 18, 53, 15);
            },
            "k",
        ),
    );
}

/** Draws a little picture written out as palette letters, its middle at x and its foot at y. */
function stamp(p: Painter, rows: string[], x: number, y: number) {
    rows.forEach((row, j) =>
        [...row].forEach((key, i) => {
            if (key !== ".") {
                p.set(x - (row.length >> 1) + i, y - rows.length + 1 + j, key as PaletteKey);
            }
        }),
    );
}

function burningTips(frame: KeyGrid, at: At, beat: number) {
    antlers(frame, at);
    // The tips themselves burn: bone paling into light, with a tongue of flame on each.
    lay(
        frame,
        layer(frame, (p) => {
            const flames = [at(30, 19), at(38, 15), at(62, 18), at(54, 15)];
            const leaning = ["..e..", "..E..", ".EY..", ".EYE.", "EYqYE", "EYqYE", ".EYE."];
            const upright = ["...e.", "..E..", "..YE.", ".EYE.", "EYqYE", "EqqYE", ".EYE."];

            flames.forEach(([x, y], i) => {
                stamp(p, (i + beat) % 2 ? leaning : upright, x, y + 1);
                p.rect(x - 1, y + 2, 3, 1, "c");
            });

            // Light runs back down the bone in flecks.
            for (const [x, y] of [at(34, 19), at(37, 18), at(57, 18), at(54, 17), at(40, 24), at(52, 23)]) {
                p.set(x, y, "Y");
            }
        }),
    );
}

function wisps(frame: KeyGrid, at: At, beat: number) {
    antlers(frame, at);
    // Loose lights that drift about the antlers.
    lay(
        frame,
        layer(frame, (p) => {
            const big = [".UiU.", "UiWiU", "iWWWi", "UiWiU", ".UiU."];
            const little = [".i.", "iWi", ".i."];

            SPIRITS.forEach(([sx, sy, large], i) => {
                const shape = large ? big : little;
                const [x, home] = at(sx, sy);
                const y = home + (((beat + i) % 4) % 3 === 0 ? 0 : 1);

                stamp(p, shape, x, y + (shape.length >> 1));

                for (let tail = 1; tail < 6; tail++) {
                    p.set(
                        x - Math.round(Math.sin((tail + beat) * 1.1) * 1.5),
                        y + (shape.length >> 1) + tail,
                        tail < 3 ? "i" : "U",
                    );
                }
            });

            for (const [x, y] of [at(30, 19), at(37, 14), at(61, 18), at(53, 14)]) {
                p.rect(x, y, 2, 1, "i");
            }
        }),
    );
}

const SPIRITS: [number, number, boolean][] = [
    [33, 11, true],
    [45, 15, true],
    [61, 10, true],
    [25, 27, false],
    [67, 28, false],
    [48, 4, false],
];

/** Pods as their stem: across, down, and how long it hangs. */
const PODS: [number, number, number][] = [
    [31, 20, 4],
    [61, 19, 4],
    [36, 15, 0],
    [53, 15, 0],
];

function lanternFruit(frame: KeyGrid, at: At) {
    antlers(frame, at);
    lay(
        frame,
        layer(frame, (p) => {
            for (const [px, py, drop] of PODS) {
                const [x, y] = at(px, py);

                if (drop) {
                    p.line(x, y + 1, x - 1, y + drop, "v");
                    p.line(x - 1, y + drop, x, y + drop + 1, "v");
                }

                p.set(x + 1, y + 1, "V");
                p.set(x + 2, y, "y");
            }
        }),
    );
    // Paper-skinned seed pods, ribbed, with the light held inside them.
    lay(
        frame,
        layer(
            frame,
            (p) => {
                for (const [px, py, drop] of PODS) {
                    const [x, y] = at(px, py);
                    const top = drop ? y + drop + 1 : y - 7;

                    pod(p, x, top);
                    p.set(x, top - 1, "V");
                    p.set(x + 1, top, "v");
                }
            },
            "r",
        ),
    );
}

function pod(p: Painter, x: number, top: number) {
    p.polygon(
        [
            [x, top],
            [x + 3, top + 2],
            [x + 2, top + 5],
            [x + 0.5, top + 7],
            [x - 1, top + 5],
            [x - 2, top + 2],
        ],
        "e",
    );
    p.line(x, top + 1, x - 1, top + 4, "E");
    p.line(x + 1, top + 1, x + 1, top + 5, "Y");
    p.set(x + 1, top + 3, "q");
    p.set(x + 2, top + 3, "E");
}

// ───────────────────────── together ─────────────────────────

/** Room about each kind for what grows from it. */
const ROOM = { mammoth: [8, 30], deer: [14, 16] } as const;
/** Where the antlers leave the head, as they are drawn. */
const ROOTED = [47, 30] as const;
/** Where the stag's antlers were drawn from, in its grown frame. */
const DRAWN = 2;

const MAMMOTHS = { mossback, pineridge: pineRidge, oldoak: oldOak };
const STAGS = { burntip: burningTips, wisp: wisps, lanternfruit: lanternFruit };

const isMammoth = (breed: BreedId): breed is keyof typeof MAMMOTHS => breed in MAMMOTHS;

export function breedAnimations(breed: BreedId): Record<string, KeyGrid[]> {
    const species = isMammoth(breed) ? "mammoth" : "deer";
    const plain = naturalAnimations(species);
    const [side, top] = ROOM[species];
    const home = eyeIn(plain.idle![0]!)!;

    const dress = (frame: KeyGrid, beat: number) => {
        const out = grow(isMammoth(breed) ? frame : darken(frame), side, top);

        if (isMammoth(breed)) {
            MAMMOTHS[breed](out);
        } else {
            // The antlers go wherever the head has gone.
            const eye = eyeIn(frame) ?? home;
            const dx = Math.round(eye.x - home.x);
            const dy = Math.round(eye.y - home.y);

            STAGS[breed](out, (x, y) => [x + DRAWN + dx, y + DRAWN + dy], beat);
        }

        return out;
    };

    // A body keeps what grew from it, with the light gone out. The lit eye of the
    // plain frame shows where the head lies, and the unlit one is what is drawn.
    const fallen = () => {
        const body = animalAnimations(species).dead![0]!;
        const out = grow(isMammoth(breed) ? body : darken(body), side, top);

        if (isMammoth(breed)) {
            MAMMOTHS[breed](out);

            return out;
        }

        const eye = eyeIn(plain.dead![0]!) ?? home;
        const dx = DRAWN + Math.round(eye.x - home.x);
        const dy = DRAWN + Math.round(eye.y - home.y);
        // The antlers have gone over with the head, and lie along the ground beyond it.
        const [rootX, rootY] = ROOTED;
        const at: At = (x, y) => [
            rootX + dx + Math.round((rootY - y) * 0.9 + (x - rootX) * 0.2),
            rootY + dy + Math.round((x - rootX) * 0.4 - (rootY - y) * 0.15),
        ];

        if (breed === "wisp") {
            antlers(out, at);
        } else {
            STAGS[breed](out, at, 0);
        }

        return remapped(out, SPENT[breed] ?? {});
    };

    return {
        walk: plain.walk!.map(dress),
        idle: plain.idle!.map(dress),
        sleep: plain.sleep!.map(dress),
        dead: [fallen()],
        bones: plain.bones!.map((frame) => grow(frame, side, top)),
    };
}

// ───────────────────────── what they leave ─────────────────────────

export function growthGrid(kind: GrowthKind, variant: number): KeyGrid {
    const painter = new Painter(18, 28, 2);
    const flip = variant % 2 ? 1 : -1;

    if (kind === "moss") {
        painter.ball(9, 24, 7, 3, ["f", "F", "v", "V"]);
        painter.ball(9 - flip * 4, 25, 3.5, 2, ["F", "v", "V", "y"]);
        toadstool(painter, 9 + flip * 3, 23);
        toadstool(painter, 7 + flip, 21);
        flower(painter, 8 - flip * 5, 22, "7");
        painter.line(9, 21, 9 - flip * 3, 16, "v");
        painter.set(9 - flip * 3, 16, "l");
    } else if (kind === "pine") {
        // Edged as softly as the trees of the forests, and only the once.
        lay(painter.grid, sprig(painter.grid, 9, 24, 18 + (variant % 3) * 3, "f"));
        painter.shadow(10, 26, 7, 2);

        return painter.grid;
    } else {
        for (const [x, top] of [
            [6, 17],
            [11 + flip, 19],
        ] as const) {
            pod(painter, x, top);
        }

        painter.line(5, 25, 13, 26, "v");
        painter.set(8, 24, "V");
    }

    painter.outline("k");
    painter.shadow(10, 26, 7, 2);

    return painter.grid;
}
