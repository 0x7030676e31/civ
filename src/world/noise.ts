import { createRng } from "../core/rng";

/** Seeded 2D simplex noise, returning values of roughly -1 to 1. */
export type Noise2D = (x: number, y: number) => number;

const SKEW = 0.5 * (Math.sqrt(3) - 1);
const UNSKEW = (3 - Math.sqrt(3)) / 6;
const GRADIENTS = new Float32Array([1, 1, -1, 1, 1, -1, -1, -1, 1, 0, -1, 0, 0, 1, 0, -1]);

function buildPermutation(seed: number): Uint8Array {
    const rng = createRng(seed);
    const shuffled = Uint8Array.from({ length: 256 }, (_, index) => index);

    for (let i = 255; i > 0; i--) {
        const j = Math.floor(rng.next() * (i + 1));
        const held = shuffled[i]!;

        shuffled[i] = shuffled[j]!;
        shuffled[j] = held;
    }

    return Uint8Array.from({ length: 512 }, (_, index) => shuffled[index & 255]!);
}

export function createNoise2D(seed: number): Noise2D {
    const permutation = buildPermutation(seed);

    /** Contribution of one simplex corner at offset (x, y). */
    const corner = (gridX: number, gridY: number, x: number, y: number) => {
        let falloff = 0.5 - x * x - y * y;

        if (falloff <= 0) {
            return 0;
        }

        const gradient = (permutation[gridX + permutation[gridY]!]! & 7) * 2;

        falloff *= falloff;

        return falloff * falloff * (GRADIENTS[gradient]! * x + GRADIENTS[gradient + 1]! * y);
    };

    return (inputX, inputY) => {
        const skew = (inputX + inputY) * SKEW;
        const cellX = Math.floor(inputX + skew);
        const cellY = Math.floor(inputY + skew);
        const unskew = (cellX + cellY) * UNSKEW;
        const x = inputX - (cellX - unskew);
        const y = inputY - (cellY - unskew);
        const stepX = x > y ? 1 : 0;
        const stepY = 1 - stepX;
        const gridX = cellX & 255;
        const gridY = cellY & 255;

        const total =
            corner(gridX, gridY, x, y) +
            corner(gridX + stepX, gridY + stepY, x - stepX + UNSKEW, y - stepY + UNSKEW) +
            corner(gridX + 1, gridY + 1, x - 1 + 2 * UNSKEW, y - 1 + 2 * UNSKEW);

        return 70 * total;
    };
}

/** Fractal Brownian motion: several octaves of noise, normalised to about -1 to 1. */
export function fbm(noise: Noise2D, x: number, y: number, octaves = 4, gain = 0.5): number {
    let amplitude = 1;
    let frequency = 1;
    let sum = 0;
    let norm = 0;

    for (let octave = 0; octave < octaves; octave++) {
        sum += amplitude * noise(x * frequency, y * frequency);
        norm += amplitude;
        amplitude *= gain;
        frequency *= 2;
    }

    return sum / norm;
}

/** Ridged noise from 0 to 1, with sharp crests where the underlying noise crosses zero. */
export function ridged(noise: Noise2D, x: number, y: number, octaves = 3): number {
    let amplitude = 0.5;
    let frequency = 1;
    let sum = 0;
    let norm = 0;

    for (let octave = 0; octave < octaves; octave++) {
        const crest = 1 - Math.abs(noise(x * frequency, y * frequency));

        sum += amplitude * crest * crest;
        norm += amplitude;
        amplitude *= 0.5;
        frequency *= 2;
    }

    return sum / norm;
}
