import { CanvasSource, Texture } from "pixi.js";
import { createRng } from "../../core/rng";
import { createNoise2D, fbm } from "../../world/noise";

/** Small generated pictures used by light and weather. */

function paint(
    width: number,
    height: number,
    pixel: (x: number, y: number) => [number, number, number, number],
    smooth = false,
    repeat = false,
): Texture {
    const canvas = document.createElement("canvas");

    canvas.width = width;
    canvas.height = height;

    const image = new ImageData(width, height);

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            image.data.set(pixel(x, y), (y * width + x) * 4);
        }
    }

    canvas.getContext("2d")!.putImageData(image, 0, 0);

    return new Texture({
        source: new CanvasSource({
            resource: canvas,
            scaleMode: smooth ? "linear" : "nearest",
            addressMode: repeat ? "repeat" : "clamp-to-edge",
        }),
    });
}

/** A round pool of light, falling off in soft steps. */
function glow(): Texture {
    return paint(64, 64, (x, y) => {
        const distance = Math.hypot(x - 31.5, y - 31.5) / 32;
        const strength = Math.max(0, 1 - distance) ** 1.6;

        return [255, 255, 255, Math.round(strength * 12) * (255 / 12)];
    });
}

/** Seamlessly repeating soft noise, for drifting fog and cloud shadows. */
function drift(seed: number, threshold: number, softness: number): Texture {
    const size = 256;
    const noise = createNoise2D(seed);

    return paint(
        size,
        size,
        (x, y) => {
            // Blending four shifted copies makes the picture wrap around without a seam.
            const u = x / size;
            const v = y / size;
            const at = (dx: number, dy: number) => fbm(noise, (x - dx) / 52, (y - dy) / 52, 3);
            const value =
                at(0, 0) * (1 - u) * (1 - v) +
                at(size, 0) * u * (1 - v) +
                at(0, size) * (1 - u) * v +
                at(size, size) * u * v;
            const strength = Math.max(0, Math.min(1, (value - threshold) / softness));

            return [255, 255, 255, Math.round(strength * 255)];
        },
        true,
        true,
    );
}

function flake(): Texture {
    return paint(2, 2, () => [255, 255, 255, 255]);
}

function streak(): Texture {
    return paint(1, 8, (_, y) => [255, 255, 255, 60 + y * 26]);
}

function glint(): Texture {
    return paint(5, 3, (x, y) => [255, 255, 255, y === 1 ? (x === 2 ? 255 : 160) : x === 2 ? 130 : 0]);
}

function leaf(): Texture {
    const rng = createRng(7);

    return paint(3, 2, (x, y) => [255, 255, 255, (x + y) % 3 === 0 && rng.chance(0.5) ? 0 : 255]);
}

/** Darkening towards the corners of the screen. */
function vignette(): Texture {
    return paint(
        64,
        64,
        (x, y) => {
            const distance = Math.hypot(x / 63 - 0.5, y / 63 - 0.5) * 1.35;
            const strength = Math.max(0, Math.min(1, (distance - 0.55) / 0.5));

            return [20, 12, 28, Math.round(strength * strength * (3 - 2 * strength) * 255)];
        },
        true,
    );
}

export interface EffectTextures {
    vignette: Texture;
    glow: Texture;
    fog: Texture;
    clouds: Texture;
    flake: Texture;
    streak: Texture;
    glint: Texture;
    leaf: Texture;
    puff: Texture;
}

let textures: EffectTextures | null = null;

/** A soft, ragged heap of cloud, lit from above. */
function puff(): Texture {
    const noise = createNoise2D(71);

    return paint(64, 64, (x, y) => {
        const away = Math.hypot(x - 31.5, y - 31.5) / 32;
        const ragged = away + fbm(noise, x / 13, y / 13, 3) * 0.28;
        const solid = Math.max(0, Math.min(1, (1 - ragged) * 2.6));
        const lit = Math.round(Math.max(0, 1 - y / 64 + fbm(noise, x / 9 + 5, y / 9, 2) * 0.35) * 4) / 4;

        return [150 + lit * 62, 150 + lit * 64, 172 + lit * 60, Math.round(solid * 6) * (255 / 6)];
    });
}

export function effectTextures(): EffectTextures {
    textures ??= {
        vignette: vignette(),
        glow: glow(),
        fog: drift(11, -0.35, 0.8),
        clouds: drift(23, 0.04, 0.35),
        flake: flake(),
        streak: streak(),
        glint: glint(),
        leaf: leaf(),
        puff: puff(),
    };

    return textures;
}
