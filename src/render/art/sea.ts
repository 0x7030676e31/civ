import type { KeyGrid } from "../pixels";
import { Painter } from "./painter";

/** A whale: a long dark back and pale belly, drawn heading right. */
function whaleBody(painter: Painter, rise: number, flukes: number) {
    // The tail, with flukes that beat.
    painter.polygon(
        [
            [6, 18],
            [1, 12 + flukes],
            [4, 16],
            [1, 22 - flukes],
        ],
        "O",
    );
    painter.ball(28, 20 - rise, 24, 7 + rise * 0.4, ["o", "o", "O", "O"]);
    painter.ellipse(32, 23 - rise * 0.4, 14, 2.4, "i");
    painter.set(46, 19 - rise, "k");
    painter.set(47, 19 - rise, "k");
    // The blowhole, where the spout comes from.
    painter.rect(37, 13 - rise, 3, 1, "K");
}

/** A spout of water, in stages: a thin column that opens into a fan and falls as spray. */
function spout(painter: Painter, step: number) {
    const height = [0, 7, 12, 15, 11, 6][step]!;

    for (let y = 0; y < height; y++) {
        const fan = Math.floor(y / 3) + (step >= 4 ? 1 : 0);

        for (let dx = -fan; dx <= fan; dx++) {
            const edge = Math.abs(dx) === fan && fan > 0;

            painter.set(38 + dx, 14 - y, edge || y > height - 3 ? "i" : "W");
        }
    }
}

/** A great whale: it swims as a dim shape, and now and then surfaces and blows. */
export function whaleAnimations(): Record<string, KeyGrid[]> {
    const swim = [0, 1, 2, 1].map((flukes) => {
        const painter = new Painter(54, 30, 4);

        painter.polygon(
            [
                [2, 20],
                [8, 15],
                [28, 13],
                [46, 16],
                [52, 20],
                [46, 25],
                [28, 28],
                [8, 25],
            ],
            "o",
        );
        painter.polygon(
            [
                [4, 20],
                [0, 14 + flukes],
                [3, 20],
                [0, 26 - flukes],
            ],
            "o",
        );

        return painter.grid;
    });

    const surface = [0, 1, 2, 3, 4, 5].map((step) => {
        const painter = new Painter(54, 40, 4);
        const rise = [0.5, 1.5, 2.5, 2.5, 1.5, 0.5][step]!;

        whaleBody(painter, rise, step % 2);
        painter.outline("k");
        // The spout is water, not a body, so it carries no outline.
        spout(painter, step);
        painter.ellipse(27, 29, 22, 2, "i");

        return painter.grid;
    });

    return { swim, surface };
}

/** A shark: a dim shape under the water, and a fin that cuts the surface. */
export function sharkAnimations(): Record<string, KeyGrid[]> {
    const swim = [0, 1, 2, 1].map((flick) => {
        const painter = new Painter(34, 16, 2);

        painter.polygon(
            [
                [32, 8],
                [26, 5],
                [16, 4],
                [8, 6],
                [1, 3 + flick],
                [4, 8],
                [1, 13 - flick],
                [8, 10],
                [16, 12],
                [26, 11],
            ],
            "o",
        );

        return painter.grid;
    });

    const fin = [0, 1, 2, 3].map((step) => {
        const painter = new Painter(26, 22, 2);

        painter.polygon(
            [
                [8, 16],
                [13 + (step % 2), 3],
                [18, 16],
            ],
            "K",
        );
        painter.polygon(
            [
                [13 + (step % 2), 3],
                [18, 16],
                [14, 16],
            ],
            "g",
        );
        painter.outline("k");
        // The wake behind it.
        painter.ellipse(13, 19, 9 + step, 1.6, "i");
        painter.ellipse(13, 19, 5, 0.9, "W");

        return painter.grid;
    });

    return { swim, fin };
}

/** A giant crab, seen from the front and a little above, scuttling sideways. */
export function crabAnimations(): Record<string, KeyGrid[]> {
    const crab = (step: number, claws: number, dead = false): KeyGrid => {
        const painter = new Painter(34, 24, 3);
        const shift = [-1, 0, 1, 0][step % 4]!;

        // Legs, three a side.
        for (const side of [-1, 1]) {
            for (let leg = 0; leg < 3; leg++) {
                const x = 17 + side * (6 + leg * 2);
                const move = dead ? 0 : (leg + step) % 2 === 0 ? shift : -shift;

                painter.line(x - side * 3, 15, x + side * 4, dead ? 14 : 20 + move, "R");
            }
        }

        painter.ball(17, 14, 10, 6.5, ["r", "R", "t", "e"]);
        painter.ellipse(17, 17, 6, 2, "E");

        // Claws raised, opening and closing.
        for (const side of [-1, 1]) {
            const x = 17 + side * 11;
            const open = dead ? 0 : (step + (side > 0 ? 0 : 2)) % 4 < 2 ? claws : -claws;

            painter.line(17 + side * 7, 13, x, 8, "R", 2);
            painter.ball(x + side * 2, 5 + open * 0.2, 4.2, 3.4, ["r", "R", "t", "t"]);
            painter.rect(x + side * 2 - 1, 2 + open * 0.4, 1, 2, "k");
        }

        painter.rect(13, 8, 2, 3, "k");
        painter.rect(19, 8, 2, 3, "k");
        painter.set(13, 8, "W");
        painter.set(19, 8, "W");
        painter.outline("k");
        painter.shadow(17, 21, 12, 2.4);

        return painter.grid;
    };

    return {
        walk: [0, 1, 2, 3].map((step) => crab(step, 2)),
        idle: [0, 1].map((step) => crab(step * 2, 1)),
        dead: [crab(0, 0, true)],
    };
}

/** A sea serpent, three coils rising out of the ground it has crawled onto. */
export function serpentAnimations(): Record<string, KeyGrid[]> {
    const serpent = (phase: number, still = false, dead = false): KeyGrid => {
        const painter = new Painter(68, 40, 4);
        const wave = (x: number) => (dead ? 0 : Math.sin(x / 5 + phase) * (still ? 1.5 : 4));

        for (let x = 2; x < 46; x++) {
            const thickness = 3 + Math.sin(x / 14) * 1;
            const y = 28 - (dead ? 0 : Math.abs(Math.sin(x / 8.5 + phase)) * (still ? 5 : 9)) + wave(x) * 0.3;

            painter.ball(x, y, thickness, thickness * 0.9, ["f", "F", "v", "V"]);
            painter.set(x, y + thickness * 0.8, "y");
        }

        // The head, raised on a neck.
        const hx = 48;
        const hy = dead ? 30 : 18 + wave(hx) * 0.4;

        painter.line(44, 27, hx, hy + 4, "F", 4);
        painter.ball(hx + 3, hy, 6, 4.4, ["f", "F", "v", "V"]);
        painter.rect(hx + 7, hy, 4, 2, "F");
        painter.set(hx + 3, hy - 2, dead ? "k" : "M");
        painter.set(hx + 4, hy - 2, dead ? "k" : "M");

        if (!dead) {
            painter.line(hx + 10, hy + 1, hx + 14, hy + 1 + Math.sin(phase * 3), "R");
        }

        // A frill along the neck and back.
        for (let x = 40; x < hx; x += 2) {
            painter.set(x, hy + 3 + (x - 40) * 0.4 - 4, "V");
        }

        painter.outline("k");
        painter.shadow(26, 36, 24, 2.6);

        return painter.grid;
    };

    return {
        walk: [0, 1, 2, 3, 4, 5].map((step) => serpent((step / 6) * Math.PI * 2)),
        idle: [0, 1, 2, 3].map((step) => serpent((step / 4) * Math.PI * 2, true)),
        dead: [serpent(0, true, true)],
    };
}
