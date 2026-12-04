import { SHADOW_KEY, type PaletteKey } from "../../content/palette";
import { createGrid, type KeyGrid } from "../pixels";

/** A list of palette keys ordered from darkest to lightest. */
export type Ramp = readonly PaletteKey[];

export type Point = readonly [number, number];

/**
 * Small drawing toolkit for building pixel art out of shapes. All coordinates
 * are in sprite pixels; anything drawn outside the canvas is ignored.
 */
export class Painter {
    readonly grid: KeyGrid;

    /**
     * `margin` adds spare room left, right and above the stated size, so that
     * swinging tools, tall hats and stretched legs are never cut off. The bottom
     * and the horizontal centre stay where they were.
     */
    constructor(
        width: number,
        height: number,
        private margin = 0,
    ) {
        this.grid = createGrid(width + margin * 2, height + margin);
    }

    set(x: number, y: number, key: PaletteKey) {
        const px = Math.floor(x) + this.margin;
        const py = Math.floor(y) + this.margin;

        if (px >= 0 && py >= 0 && px < this.grid.width && py < this.grid.height) {
            this.grid.pixels[py * this.grid.width + px] = key.charCodeAt(0);
        }
    }

    isFilled(atX: number, atY: number): boolean {
        const x = atX + this.margin;
        const y = atY + this.margin;

        if (x < 0 || y < 0 || x >= this.grid.width || y >= this.grid.height) {
            return false;
        }

        return this.grid.pixels[y * this.grid.width + x] !== 0;
    }

    rect(x: number, y: number, width: number, height: number, key: PaletteKey) {
        for (let dy = 0; dy < height; dy++) {
            for (let dx = 0; dx < width; dx++) {
                this.set(x + dx, y + dy, key);
            }
        }
    }

    ellipse(centerX: number, centerY: number, radiusX: number, radiusY: number, key: PaletteKey) {
        this.forEllipse(centerX, centerY, radiusX, radiusY, (x, y) => this.set(x, y, key));
    }

    /** An ellipse shaded as a rounded volume, lit from the upper left. */
    ball(centerX: number, centerY: number, radiusX: number, radiusY: number, ramp: Ramp) {
        this.forEllipse(centerX, centerY, radiusX, radiusY, (x, y, normalX, normalY) => {
            const light = 0.5 - normalX * 0.3 - normalY * 0.45;
            const level = Math.max(0, Math.min(ramp.length - 1, Math.floor(light * ramp.length)));

            this.set(x, y, ramp[level]!);
        });
    }

    polygon(points: readonly Point[], key: PaletteKey) {
        const ys = points.map((point) => point[1]);

        for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
            const scanline = y + 0.5;
            const crossings: number[] = [];

            points.forEach(([x1, y1], index) => {
                const [x2, y2] = points[(index + 1) % points.length]!;

                if (y1 <= scanline !== y2 <= scanline) {
                    crossings.push(x1 + ((scanline - y1) / (y2 - y1)) * (x2 - x1));
                }
            });

            crossings.sort((a, b) => a - b);

            for (let i = 0; i + 1 < crossings.length; i += 2) {
                for (let x = Math.round(crossings[i]!); x < Math.round(crossings[i + 1]!); x++) {
                    this.set(x, y, key);
                }
            }
        }
    }

    line(x1: number, y1: number, x2: number, y2: number, key: PaletteKey, thickness = 1) {
        const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)) * 2));

        for (let step = 0; step <= steps; step++) {
            const amount = step / steps;
            const x = x1 + (x2 - x1) * amount;
            const y = y1 + (y2 - y1) * amount;

            for (let offset = 0; offset < thickness; offset++) {
                this.set(x + offset, y, key);
            }
        }
    }

    /** Adds a one pixel border around everything drawn so far. */
    outline(key: PaletteKey = "k") {
        const { width, height } = this.grid;
        const edge: Point[] = [];

        for (let y = -this.margin; y < height - this.margin; y++) {
            for (let x = -this.margin; x < width - this.margin; x++) {
                const touches =
                    this.isFilled(x - 1, y) ||
                    this.isFilled(x + 1, y) ||
                    this.isFilled(x, y - 1) ||
                    this.isFilled(x, y + 1);

                if (!this.isFilled(x, y) && touches) {
                    edge.push([x, y]);
                }
            }
        }

        for (const [x, y] of edge) {
            this.set(x, y, key);
        }
    }

    /** Soft ground shadow. Only fills empty pixels, so call it after outlining. */
    shadow(centerX: number, centerY: number, radiusX: number, radiusY: number) {
        this.forEllipse(centerX, centerY, radiusX, radiusY, (x, y) => {
            if (!this.isFilled(x, y)) {
                this.set(x, y, SHADOW_KEY as PaletteKey);
            }
        });
    }

    private forEllipse(
        centerX: number,
        centerY: number,
        radiusX: number,
        radiusY: number,
        visit: (x: number, y: number, normalX: number, normalY: number) => void,
    ) {
        for (let y = Math.floor(centerY - radiusY); y <= Math.ceil(centerY + radiusY); y++) {
            for (let x = Math.floor(centerX - radiusX); x <= Math.ceil(centerX + radiusX); x++) {
                const normalX = (x + 0.5 - centerX) / radiusX;
                const normalY = (y + 0.5 - centerY) / radiusY;

                if (normalX * normalX + normalY * normalY <= 1) {
                    visit(x, y, normalX, normalY);
                }
            }
        }
    }
}
