export function clamp(value: number, min: number, max: number): number {
    return value < min ? min : value > max ? max : value;
}

export function clamp01(value: number): number {
    return clamp(value, 0, 1);
}

export function lerp(from: number, to: number, amount: number): number {
    return from + (to - from) * amount;
}

/** Smooth 0 to 1 transition as `value` moves from `edge0` to `edge1`. */
export function smoothstep(edge0: number, edge1: number, value: number): number {
    const amount = clamp01((value - edge0) / (edge1 - edge0));

    return amount * amount * (3 - 2 * amount);
}

/**
 * Exponential smoothing: moves `current` towards `target` at a rate that does not
 * depend on the frame rate. The remaining gap halves every 0.69 / speed seconds.
 * See https://lisyarus.github.io/blog/posts/exponential-smoothing.html
 */
export function smooth(current: number, target: number, speed: number, delta: number): number {
    return target + (current - target) * Math.exp(-speed * delta);
}
