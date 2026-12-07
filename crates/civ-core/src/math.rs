//! Small pieces of arithmetic used all over.

/// `value` held between 0 and 1.
pub fn clamp01(value: f64) -> f64 {
    value.clamp(0.0, 1.0)
}

/// The point `amount` of the way from `from` to `to`.
pub fn lerp(from: f64, to: f64, amount: f64) -> f64 {
    from + (to - from) * amount
}

/// A smooth 0 to 1 transition as `value` moves from `edge0` to `edge1`.
pub fn smoothstep(edge0: f64, edge1: f64, value: f64) -> f64 {
    let amount = clamp01((value - edge0) / (edge1 - edge0));

    amount * amount * (3.0 - 2.0 * amount)
}

/// Exponential smoothing: moves `current` towards `target` at a rate that does not depend on the frame rate.
/// The remaining gap halves every `0.69 / speed` seconds.
pub fn smooth(current: f64, target: f64, speed: f64, seconds: f64) -> f64 {
    target + (current - target) * libm::exp(-speed * seconds)
}
