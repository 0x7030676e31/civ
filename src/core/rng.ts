/**
 * Deterministic, seedable randomness. Each simulation system gets its own stream,
 * so adding a random call in one system never shifts the results of another.
 */

/** Hashes a string or number into a 32 bit seed. */
export function hashSeed(input: string | number): number {
    const text = String(input);
    let first = 0xdeadbeef ^ text.length;
    let second = 0x41c6ce57 ^ text.length;

    for (let index = 0; index < text.length; index++) {
        const code = text.charCodeAt(index);

        first = Math.imul(first ^ code, 2654435761);
        second = Math.imul(second ^ code, 1597334677);
    }

    first = Math.imul(first ^ (first >>> 16), 2246822507) ^ Math.imul(second ^ (second >>> 13), 3266489909);

    return first >>> 0;
}

/** Stateless hash of three integers, used for per-tile randomness. */
export function hash3(a: number, b: number, c: number): number {
    let hash = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;

    hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
    hash ^= hash >>> 16;

    return hash >>> 0;
}

/** hash3 mapped to the range [0, 1). */
export function hash01(a: number, b: number, c: number): number {
    return hash3(a, b, c) / 4294967296;
}

export interface Rng {
    /** Float in [0, 1). */
    next(): number;
    /** Integer in [min, max], both inclusive. */
    int(min: number, max: number): number;
    range(min: number, max: number): number;
    pick<T>(items: readonly T[]): T;
    chance(probability: number): boolean;
}

/** An sfc32 generator. */
export function createRng(seed: number): Rng {
    let a = seed >>> 0;
    let b = (seed ^ 0x9e3779b9) >>> 0;
    let c = (seed ^ 0x85ebca6b) >>> 0;
    let counter = 1;

    const next = () => {
        a >>>= 0;
        b >>>= 0;
        c >>>= 0;
        counter >>>= 0;

        const sum = (a + b) | 0;

        a = b ^ (b >>> 9);
        b = (c + (c << 3)) | 0;
        c = (c << 21) | (c >>> 11);
        counter = (counter + 1) | 0;

        const result = (sum + counter) | 0;

        c = (c + result) | 0;

        return (result >>> 0) / 4294967296;
    };

    // Warm up, so that similar seeds diverge.
    for (let i = 0; i < 12; i++) {
        next();
    }

    return {
        next,
        int: (min, max) => min + Math.floor(next() * (max - min + 1)),
        range: (min, max) => min + next() * (max - min),
        pick: (items) => items[Math.floor(next() * items.length)]!,
        chance: (probability) => next() < probability,
    };
}

/** A short seed for a world, as typed into the menu or made on the spot. */
export function randomSeed(): string {
    return Math.random().toString(36).slice(2, 8);
}
