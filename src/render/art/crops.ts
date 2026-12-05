import { createRng } from "../../core/rng";
import type { CropKind } from "../../game/crops";
import type { KeyGrid } from "../pixels";
import type { CropStage } from "./buildings";
import { Painter } from "./painter";

/** One plant of a crop other than wheat, standing at the foot of its stem. */
function plant(painter: Painter, kind: CropKind, stage: CropStage, x: number, y: number, sway: number) {
    const ripe = stage === "ripe";

    if (kind === "turnip") {
        painter.line(x, y, x - 2 + sway, y - (ripe ? 4 : 3), "v");
        painter.line(x, y, x + 2 + sway, y - (ripe ? 4 : 3), "V");
        painter.set(x + sway, y - 3, "y");

        if (ripe) {
            painter.rect(x - 1, y, 3, 2, "7");
            painter.rect(x - 1, y + 1, 3, 1, "W");
        }
    } else if (kind === "barley") {
        const height = ripe ? 6 : 3;

        painter.line(x, y, x + sway, y - height, ripe ? "N" : "y");

        if (ripe) {
            painter.rect(x + sway, y - height - 1, 1, 3, "c");
            painter.set(x + sway + 1, y - height, "s");
            painter.set(x + sway - 1, y - height - 1, "s");
        }
    } else {
        const height = ripe ? 9 : 4;

        painter.line(x, y, x + sway, y - height, "v", 2);
        painter.line(x, y - 2, x - 3 + sway, y - 4, "V");
        painter.line(x + 1, y - 4, x + 4 + sway, y - 6, "y");

        if (ripe) {
            painter.rect(x + sway + 1, y - 6, 2, 3, "Y");
            painter.set(x + sway, y - height - 1, "s");
        }
    }
}

/** A tilled field of turnips, barley or maize at some stage of growth. */
export function fieldFrames(kind: CropKind, stage: CropStage): KeyGrid[] {
    return Array.from({ length: 4 }, (_, frame) => {
        const painter = new Painter(66, 40, 6);
        const rng = createRng(77);

        painter.ellipse(33, 22, 31, 16, "B");
        painter.rect(5, 9, 56, 26, "B");

        for (let row = 0; row < 4; row++) {
            const y = 13 + row * 7;
            const spacing = kind === "barley" ? 4 : kind === "maize" ? 7 : 6;

            painter.rect(6, y + 2, 54, 1, "b");
            painter.rect(6, y, 54, 1, "n");

            for (let x = 9; x < 58; x += spacing) {
                const at = x + rng.int(0, 1);

                if (stage === "sown") {
                    if (rng.chance(0.65)) {
                        painter.set(at, y, "y");
                    }
                } else {
                    const sway = Math.round(Math.sin((frame / 4) * Math.PI * 2 + x * 0.25 + row) * 0.6);

                    plant(painter, kind, stage, at, y + 1, sway);
                }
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
