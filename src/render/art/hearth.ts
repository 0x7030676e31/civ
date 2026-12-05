import type { KeyGrid } from "../pixels";
import { drum, flame } from "./buildings";
import { Painter } from "./painter";

/*
 * The heart of the camp, and the things set about it of an evening.
 */

const frames = (draw: (frame: number, phase: number) => KeyGrid) =>
    Array.from({ length: 6 }, (_, frame) => draw(frame, (frame / 6) * Math.PI * 2));

/** The campfire: a built-up hearth with a great pot slung over it on three poles. */
export function hearth(): KeyGrid[] {
    return frames((frame, phase) => {
        const painter = new Painter(48, 48, 6);

        painter.line(11, 36, 24, 6, "b", 2);
        drum(painter, 24, 35, 18, 4, ["g", "G", "w"]);
        painter.ellipse(24, 31, 18.5, 6.5, "w");
        painter.ellipse(24, 31, 14, 4.8, "K");
        flame(painter, 19, 33, 5, phase);
        flame(painter, 29, 33, 5, phase + 2.5);
        flame(painter, 24, 35, 4, phase + 4);
        painter.line(24, 8, 24, 17, "G");
        painter.ball(24, 23, 9, 7, ["k", "K", "g"]);
        painter.ellipse(24, 18, 9, 2.6, "G");
        painter.ellipse(24, 18, 7, 1.8, "e");
        painter.set(21 + (frame % 3) * 2, 17, "Y");
        painter.line(37, 37, 24, 6, "B", 2);
        painter.line(13, 40, 24, 6, "n", 2);

        // Split wood stacked ready beside it.
        for (const [x, y] of [
            [43, 40],
            [48, 40],
            [45.5, 36],
        ] as const) {
            painter.ball(x, y, 2.8, 2.6, ["b", "B", "n"]);
            painter.ellipse(x, y, 1.3, 1.2, "N");
        }

        painter.outline("k");

        for (let puff = 0; puff < 3; puff++) {
            const age = (frame / 6 + puff / 3) % 1;

            painter.ball(24 + Math.sin(age * 6 + puff) * 3, 14 - age * 16, 1.4 + age * 1.8, 1.2 + age, [
                "w",
                "W",
                "W",
            ]);
        }

        painter.shadow(27, 36, 23, 9);

        return painter.grid;
    });
}

/** A log split flat to sit on, with a skin thrown over part of it. */
export function logSeat(view: "s" | "n" | "w"): KeyGrid[] {
    if (view === "w") {
        const painter = new Painter(16, 32, 3);

        painter.ball(3, 9, 2.6, 2.2, ["g", "G", "w"]);
        painter.ball(13, 9, 2.6, 2.2, ["g", "G", "w"]);
        painter.ball(3, 23, 2.6, 2.2, ["g", "G", "w"]);
        painter.ball(13, 23, 2.6, 2.2, ["g", "G", "w"]);
        // The flat face runs away from us, bark rolled under either side.
        painter.rect(4, 4, 8, 21, "N");
        painter.rect(3, 5, 2, 21, "B");
        painter.rect(11, 5, 2, 21, "b");
        painter.line(7, 5, 7, 12, "n");
        painter.line(9, 16, 9, 23, "n");
        painter.line(6, 19, 6, 24, "s");
        // The sawn end towards us: bark about the pale wood.
        painter.ellipse(8, 26, 5, 3, "B");
        painter.ellipse(8, 25.6, 3.4, 1.9, "N");
        painter.ellipse(8, 25.6, 1.6, 0.9, "n");
        painter.outline("k");
        painter.shadow(10, 27, 7, 3);

        return [painter.grid];
    }

    const painter = new Painter(32, 18, 3);

    painter.ball(7, 13, 3, 2.4, ["g", "G", "w"]);
    painter.ball(25, 13, 3, 2.4, ["g", "G", "w"]);
    painter.rect(5, 5, 22, 7, "B");
    painter.rect(5, 5, 22, 3, "N");
    painter.rect(5, 11, 22, 1, "b");

    for (const x of [5, 27]) {
        painter.ellipse(x, 8.5, 3, 3.6, "n");
        painter.ellipse(x, 8.5, 1.8, 2.2, "N");
        painter.set(x, 8, "B");
    }

    if (view === "s") {
        painter.rect(12, 4, 9, 9, "s");
        painter.rect(12, 11, 9, 2, "N");
        painter.set(14, 7, "R");
        painter.set(18, 8, "R");
    }

    painter.outline("k");
    painter.shadow(17, 14, 14, 2.6);

    return [painter.grid];
}

/** A small pot over its own little fire. */
export function cookPot(): KeyGrid[] {
    return frames((frame, phase) => {
        const painter = new Painter(16, 24, 3);

        painter.line(3, 20, 8, 3, "B");
        painter.line(13, 20, 8, 3, "b");
        flame(painter, 8, 21, 3, phase);
        painter.line(8, 4, 8, 9, "G");
        painter.ball(8, 13, 4.8, 4.2, ["k", "K", "g"]);
        painter.ellipse(8, 10, 4.8, 1.5, "G");
        painter.ellipse(8, 10, 3.4, 1, "t");
        painter.ball(4, 21, 2, 1.5, ["g", "G", "w"]);
        painter.ball(12, 21, 2, 1.5, ["g", "G", "w"]);
        painter.outline("k");

        for (let puff = 0; puff < 2; puff++) {
            const age = (frame / 6 + puff / 2) % 1;

            painter.ball(8 + Math.sin(age * 6) * 2, 7 - age * 9, 1 + age, 0.9 + age * 0.6, ["w", "W", "W"]);
        }

        painter.shadow(9, 21, 7, 2);

        return painter.grid;
    });
}
