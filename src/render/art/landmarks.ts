import type { Painter } from "./painter";

/*
 * Side on, a building shows no way in. Those that would look the same either way
 * carry something of their own at the end that faces the path.
 */

/** A skull with antlers on a pole, hung with a red strip: the mark of a hide tent. */
export function antlerPole(painter: Painter, x: number, foot: number) {
    painter.rect(x, foot - 24, 2, 24, "B");
    painter.rect(x - 3, foot - 17, 3, 9, "R");
    painter.rect(x - 3, foot - 8, 1, 2, "r");

    for (const lean of [-1, 1]) {
        painter.line(x, foot - 24, x + lean * 6, foot - 31, "c", 2);
        painter.line(x + lean * 3, foot - 28, x + lean * 2, foot - 33, "c");
        painter.line(x + lean * 5, foot - 30, x + lean * 8, foot - 29, "c");
    }

    painter.ball(x + 1, foot - 22, 3.4, 4, ["N", "s", "c"]);
    painter.set(x - 1, foot - 23, "k");
    painter.set(x + 2, foot - 23, "k");
}

/** A hoist beam with a sack swinging from it. */
export function hoist(painter: Painter, x: number, top: number) {
    painter.rect(x - 10, top, 13, 2, "n");
    painter.line(x, top + 8, x - 6, top + 2, "B", 2);
    painter.line(x - 8, top + 2, x - 8, top + 6, "s");
    painter.ball(x - 7.5, top + 10, 3.8, 4, ["n", "N", "s"]);
    painter.rect(x - 9, top + 6, 3, 1, "R");
}

/** The first sheaf of the harvest, raised on a pole. */
export function sheaf(painter: Painter, x: number, foot: number) {
    painter.rect(x, foot - 22, 2, 22, "B");
    painter.polygon(
        [
            [x - 6, foot - 34],
            [x + 8, foot - 34],
            [x + 2, foot - 25],
            [x, foot - 25],
        ],
        "E",
    );
    painter.polygon(
        [
            [x, foot - 25],
            [x + 2, foot - 25],
            [x + 6, foot - 18],
            [x - 4, foot - 18],
        ],
        "N",
    );
    painter.rect(x - 1, foot - 26, 4, 2, "R");

    for (let i = -5; i <= 6; i += 3) {
        painter.set(x + i, foot - 34 + (Math.abs(i) % 2), "Y");
        painter.line(x + 1, foot - 26, x + i, foot - 32, "N");
    }
}

/** A tall pole with a long banner. */
export function standard(painter: Painter, x: number, foot: number) {
    painter.rect(x, foot - 40, 2, 40, "B");
    painter.ball(x + 1, foot - 41, 2, 2, ["e", "E", "Y"]);
    painter.rect(x - 8, foot - 37, 10, 1, "Y");
    painter.rect(x - 7, foot - 36, 7, 17, "R");
    painter.rect(x - 7, foot - 36, 2, 17, "t");
    painter.rect(x - 7, foot - 19, 2, 3, "R");
    painter.rect(x - 2, foot - 19, 2, 3, "R");
    painter.rect(x - 5, foot - 31, 3, 5, "Y");
}

/** A tall pole flying a blue pennant, with a gourd tied under it. */
export function pennant(painter: Painter, x: number, foot: number) {
    painter.rect(x, foot - 36, 2, 36, "B");
    painter.polygon(
        [
            [x, foot - 36],
            [x - 7, foot - 32],
            [x, foot - 27],
        ],
        "u",
    );
    painter.rect(x - 3, foot - 33, 3, 2, "U");
    painter.ball(x - 1, foot - 18, 2.8, 3.4, ["e", "E", "N"]);
}
