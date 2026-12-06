import { createNoise2D, type Noise2D } from "./noise";
import type { SurfaceSample } from "./terrain";
import { FIELD_NAMES, TILE, type Fields, type WorldGen } from "./worldgen";

/** World pixels between exact samples, for ground drawn in full. Pixels in between are interpolated. */
const STEP = 4;

/** Extra samples around the area, needed by the interpolation and slope lookups. */
const PADDING = 3;

const EXTRA = ["variation", "grain", "rift"] as const;
const CHANNELS = [...FIELD_NAMES, ...EXTRA];
const CHANNEL = Object.fromEntries(CHANNELS.map((name, index) => [name, index])) as Record<
    (typeof CHANNELS)[number],
    number
>;

type Weights = readonly (readonly [number, number, number, number])[];

const weightTables = new Map<number, Weights>();

/** Catmull-Rom weights for each of the offsets between samples, which keeps contours smooth. */
function weightsFor(step: number): Weights {
    let table = weightTables.get(step);

    if (!table) {
        table = Array.from({ length: step }, (_, offset) => {
            const t = offset / step;
            const t2 = t * t;
            const t3 = t2 * t;

            return [
                (-t3 + 2 * t2 - t) / 2,
                (3 * t3 - 5 * t2 + 2) / 2,
                (-3 * t3 + 4 * t2 + t) / 2,
                (t3 - t2) / 2,
            ] as const;
        });
        weightTables.set(step, table);
    }

    return table;
}

/** Pixel rows readable above the top and below the bottom, for slope lookups. */
const ROWS_ABOVE = 4;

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
    private weights: Weights;
    /** For each pixel row read (from a little above the top), where its four grid rows start and their weights. */
    private rowStart!: Int32Array;
    private rowWeights!: Float32Array;

    constructor(
        gen: WorldGen,
        readonly originX: number,
        readonly originY: number,
        width: number,
        height: number,
        /** Pixels between exact samples: coarser is much quicker, and fine for a first sketch. */
        step = STEP,
    ) {
        this.weights = weightsFor(step);
        this.columns = Math.ceil(width / step) + PADDING * 2 + 1;
        this.rows = Math.ceil(height / step) + PADDING * 2 + 1;
        this.data = CHANNELS.map(() => new Float32Array(this.columns * this.rows));
        this.stretchedWidth = width + MARGIN * 2;

        const noise = extraNoise(gen.seed);
        const fields = {} as Fields;

        for (let row = 0; row < this.rows; row++) {
            for (let column = 0; column < this.columns; column++) {
                const x = (originX + (column - PADDING) * step) / TILE;
                const y = (originY + (row - PADDING) * step) / TILE;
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

        this.stretched = this.stretchRows(step);

        // Which grid rows each pixel row blends, and how much: the same for every pixel along it.
        const span = height + ROWS_ABOVE * 2;

        this.rowStart = new Int32Array(span);
        this.rowWeights = new Float32Array(span * 4);

        for (let at = 0; at < span; at++) {
            const y = at - ROWS_ABOVE;
            const down = this.weights[((y % step) + step) % step]!;

            this.rowStart[at] = (Math.floor(y / step) + PADDING - 1) * this.stretchedWidth;
            this.rowWeights.set(down, at * 4);
        }
    }

    /** Interpolates every grid row horizontally once, so pixel reads only blend four rows. */
    private stretchRows(step: number) {
        return this.data.map((grid) => {
            const stretched = new Float32Array(this.rows * this.stretchedWidth);

            for (let row = 0; row < this.rows; row++) {
                for (let index = 0; index < this.stretchedWidth; index++) {
                    const x = index - MARGIN;
                    const start = row * this.columns + Math.floor(x / step) + PADDING - 1;
                    const weights = this.weights[((x % step) + step) % step]!;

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
        const at = y + ROWS_ABOVE;
        const data = this.stretched[channel]!;
        const width = this.stretchedWidth;
        const start = this.rowStart[at]! + x + MARGIN;
        const down = at * 4;
        const weights = this.rowWeights;

        return (
            data[start]! * weights[down]! +
            data[start + width]! * weights[down + 1]! +
            data[start + width * 2]! * weights[down + 2]! +
            data[start + width * 3]! * weights[down + 3]!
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
