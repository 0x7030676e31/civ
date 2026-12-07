import type { KeyGrid } from "../pixels";
import { Painter } from "./painter";

/** A hooded figure of chaos, swaying where it stands and drifting when it moves. */
export function shadeAnimations(): Record<string, KeyGrid[]> {
    const frame = (step: number, drifting: boolean): KeyGrid => {
        const painter = new Painter(26, 36, 9);
        const sway = Math.sin((step / 4) * Math.PI * 2) * (drifting ? 2 : 1.2);
        const hem = step % 2;

        painter.polygon(
            [
                [13, 3],
                [20, 10],
                [22 + sway, 30],
                [17, 27 + hem],
                [13, 32],
                [9, 27 - hem],
                [4 - sway, 30],
                [6, 10],
            ],
            "p",
        );
        painter.ball(13, 14, 7, 11, ["p", "p", "P", "P"]);
        painter.ball(13, 9, 4, 4.5, ["p", "P", "P", "m"]);
        painter.rect(10, 9, 2, 2, "M");
        painter.rect(15, 9, 2, 2, "M");

        for (let i = 0; i < 4; i++) {
            painter.set(7 + i * 4 + hem, 30 + ((i + step) % 3), "P");
        }

        painter.line(6, 14, 2, 22 + sway, "P", 2);
        painter.line(20, 14, 24, 22 - sway, "P", 2);
        painter.outline("k");
        painter.shadow(13, 34, 8, 1.6);

        return painter.grid;
    };

    const four = [0, 1, 2, 3];

    return {
        walk: four.map((step) => frame(step, true)),
        idle: four.map((step) => frame(step, false)),
        dead: [frame(0, false)],
    };
}
