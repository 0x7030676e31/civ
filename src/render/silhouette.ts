/*
 * The shape of a picture: whether the pointer is really on it, and a rim to draw
 * around it so that it can be told apart from whatever stands about it.
 */

/** Anything fainter than this is shadow or haze, and does not count as the thing itself. */
const SOLID = 150;

const seen = new WeakMap<HTMLCanvasElement, Uint8Array>();

function maskOf(image: HTMLCanvasElement): Uint8Array {
    let mask = seen.get(image);

    if (!mask) {
        const { data } = image.getContext("2d")!.getImageData(0, 0, image.width, image.height);

        mask = new Uint8Array(image.width * image.height);

        for (let i = 0; i < mask.length; i++) {
            mask[i] = data[i * 4 + 3]! > SOLID ? 1 : 0;
        }

        seen.set(image, mask);
    }

    return mask;
}

export interface Bounds {
    left: number;
    top: number;
    /** Both one past the last solid pixel. */
    right: number;
    bottom: number;
}

const edges = new WeakMap<HTMLCanvasElement, Bounds>();

/** The box about what is really drawn in a picture, without the empty canvas around it. */
export function boundsOf(image: HTMLCanvasElement): Bounds {
    let bounds = edges.get(image);

    if (!bounds) {
        const mask = maskOf(image);

        bounds = { left: image.width, top: image.height, right: 0, bottom: 0 };

        for (let i = 0; i < mask.length; i++) {
            if (mask[i]) {
                const x = i % image.width;
                const y = Math.floor(i / image.width);

                bounds.left = Math.min(bounds.left, x);
                bounds.top = Math.min(bounds.top, y);
                bounds.right = Math.max(bounds.right, x + 1);
                bounds.bottom = Math.max(bounds.bottom, y + 1);
            }
        }

        edges.set(image, bounds);
    }

    return bounds;
}

/** Whether a pixel of a picture, or one right beside it, is part of the thing drawn. */
export function covers(image: HTMLCanvasElement, x: number, y: number): boolean {
    const column = Math.floor(x);
    const row = Math.floor(y);

    if (column < -1 || row < -1 || column > image.width || row > image.height) {
        return false;
    }

    const mask = maskOf(image);

    return [
        [0, 0],
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
    ].some(([dx, dy]) => {
        const cx = column + dx!;
        const cy = row + dy!;

        return (
            cx >= 0 && cy >= 0 && cx < image.width && cy < image.height && mask[cy * image.width + cx] === 1
        );
    });
}

const rims = new WeakMap<HTMLCanvasElement, Map<string, HTMLCanvasElement>>();

/** A rim one pixel wide around a picture, with a faint wash over it. One pixel larger on every side. */
export function rimOf(image: HTMLCanvasElement, color: string): HTMLCanvasElement {
    let held = rims.get(image);

    if (!held) {
        held = new Map();
        rims.set(image, held);
    }

    let rim = held.get(color);

    if (rim) {
        return rim;
    }

    const mask = maskOf(image);
    const { width, height } = image;
    const at = (x: number, y: number) =>
        x >= 0 && y >= 0 && x < width && y < height && mask[y * width + x] === 1;

    rim = document.createElement("canvas");
    rim.width = width + 2;
    rim.height = height + 2;

    const context = rim.getContext("2d")!;

    context.fillStyle = color;

    for (let y = -1; y <= height; y++) {
        for (let x = -1; x <= width; x++) {
            if (at(x, y)) {
                context.globalAlpha = 0.16;
            } else if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) {
                context.globalAlpha = 1;
            } else {
                continue;
            }

            context.fillRect(x + 1, y + 1, 1, 1);
        }
    }

    held.set(color, rim);

    return rim;
}
