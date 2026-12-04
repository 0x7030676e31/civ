import { createNoise2D, type Noise2D } from "./noise";
import type { SurfaceSample } from "./terrain";
import { FIELD_NAMES, TILE, type Fields, type WorldGen } from "./worldgen";

/** World pixels between exact samples. Pixels in between are interpolated. */
const STEP = 4;

/** Extra samples around the area, needed by the interpolation and slope lookups. */
const PADDING = 3;

const EXTRA = ["variation", "grain", "rift"] as const;
const CHANNELS = [...FIELD_NAMES, ...EXTRA];
const CHANNEL = Object.fromEntries(CHANNELS.map((name, index) => [name, index])) as Record<
    (typeof CHANNELS)[number],
    number
>;

/** Catmull-Rom weights for each of the STEP offsets, which keeps contours smooth. */
const WEIGHTS = Array.from({ length: STEP }, (_, offset) => {
    const t = offset / STEP;
    const t2 = t * t;
    const t3 = t2 * t;

    return [
        (-t3 + 2 * t2 - t) / 2,
        (3 * t3 - 5 * t2 + 2) / 2,
        (-3 * t3 + 4 * t2 + t) / 2,
        (t3 - t2) / 2,
    ] as const;
});

/** Pixels readable beyond the left and right edges, for slope lookups. */
const MARGIN = 2;

const noiseCache = new Map<number, Record<(typeof EXTRA)[number], Noise2D>>();

function extraNoise(seed: number) {
    let noise = noiseCache.get(seed);

    if (!noise) {
        noise = {
            variation: createNoise2D(seed ^ 0xa00a),
            grain: createNoise2D(seed ^ 0xd00d),
            rift: createNoise2D(seed ^ 0xb00b),
        };
        noiseCache.set(seed, noise);
    }

    return noise;
}

/**
 * Samples the world fields on a coarse grid and reads them back smoothly per pixel.
 * The grid is aligned to world coordinates, so neighbouring chunks join seamlessly.
 */
export class FieldSampler {
    private columns: number;
    private rows: number;
    private data: Float32Array[];
    private stretched: Float32Array[];
    private stretchedWidth: number;

    constructor(
        gen: WorldGen,
        readonly originX: number,
        readonly originY: number,
        width: number,
        height: number,
    ) {
        this.columns = Math.ceil(width / STEP) + PADDING * 2 + 1;
        this.rows = Math.ceil(height / STEP) + PADDING * 2 + 1;
        this.data = CHANNELS.map(() => new Float32Array(this.columns * this.rows));
        this.stretchedWidth = width + MARGIN * 2;

        const noise = extraNoise(gen.seed);
        const fields = {} as Fields;

        for (let row = 0; row < this.rows; row++) {
            for (let column = 0; column < this.columns; column++) {
                const x = (originX + (column - PADDING) * STEP) / TILE;
                const y = (originY + (row - PADDING) * STEP) / TILE;
                const index = row * this.columns + column;

                gen.fields(x, y, fields);

                for (const name of FIELD_NAMES) {
                    this.data[CHANNEL[name]]![index] = fields[name];
                }

                const crack = 1 - Math.abs(noise.rift(x / 13, y / 13) * 0.8 + noise.rift(x / 4, y / 4) * 0.2);

                this.data[CHANNEL.variation]![index] = noise.variation(x / 7, y / 7);
                this.data[CHANNEL.grain]![index] =
                    noise.grain(x / 2.8, y / 2.1) * 0.75 + noise.grain(x / 1.2 + 31, y / 1.2) * 0.25;
                this.data[CHANNEL.rift]![index] = Math.pow(crack, 9);
            }
        }

        this.stretched = this.stretchRows();
    }

    /** Interpolates every grid row horizontally once, so pixel reads only blend four rows. */
    private stretchRows() {
        return this.data.map((grid) => {
            const stretched = new Float32Array(this.rows * this.stretchedWidth);

            for (let row = 0; row < this.rows; row++) {
                for (let index = 0; index < this.stretchedWidth; index++) {
                    const x = index - MARGIN;
                    const start = row * this.columns + Math.floor(x / STEP) + PADDING - 1;
                    const weights = WEIGHTS[((x % STEP) + STEP) % STEP]!;

                    stretched[row * this.stretchedWidth + index] =
                        grid[start]! * weights[0] +
                        grid[start + 1]! * weights[1] +
                        grid[start + 2]! * weights[2] +
                        grid[start + 3]! * weights[3];
                }
            }

            return stretched;
        });
    }

    /** Interpolated value of one channel at a pixel offset from the origin. */
    private value(channel: number, x: number, y: number): number {
        const row = Math.floor(y / STEP) + PADDING - 1;
        const down = WEIGHTS[((y % STEP) + STEP) % STEP]!;
        const data = this.stretched[channel]!;
        const width = this.stretchedWidth;
        const start = row * width + x + MARGIN;

        return (
            data[start]! * down[0] +
            data[start + width]! * down[1] +
            data[start + width * 2]! * down[2] +
            data[start + width * 3]! * down[3]
        );
    }

    elevation(x: number, y: number): number {
        return this.value(CHANNEL.elevation, x, y);
    }

    rift(x: number, y: number): number {
        return Math.max(0, Math.min(255, this.value(CHANNEL.rift, x, y) * 255));
    }

    /** Fills a full surface sample for one pixel. */
    read(x: number, y: number, sample: SurfaceSample) {
        for (const name of FIELD_NAMES) {
            sample.fields[name] = this.value(CHANNEL[name], x, y);
        }

        sample.slopeX = this.elevation(x + 2, y) - this.elevation(x - 2, y);
        sample.slopeY = this.elevation(x, y + 2) - this.elevation(x, y - 2);
        sample.variation = this.value(CHANNEL.variation, x, y);
        sample.grain = this.value(CHANNEL.grain, x, y);
    }
}
