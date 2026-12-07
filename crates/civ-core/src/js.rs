//! Arithmetic that behaves as the TypeScript game's did, so that ported code gives the same answers.

const TWO_TO_32: f64 = 4_294_967_296.0;

/// `Math.round`: halves go up, also below zero.
pub fn round(value: f64) -> f64 {
    let below = value.floor();

    if value - below >= 0.5 { below + 1.0 } else { below }
}

/// What `value | 0` does: the integer part, wrapped into 32 bits.
pub fn to_int32(value: f64) -> i32 {
    if !value.is_finite() {
        return 0;
    }

    value.trunc().rem_euclid(TWO_TO_32) as u32 as i32
}

/// `seed ^ salt` as JavaScript computes it: a signed 32 bit number.
pub fn salted(seed: u32, salt: u32) -> i64 {
    i64::from((seed ^ salt) as i32)
}

/// Writing to a `Uint8ClampedArray`: clamped, with halves going to the even number.
pub fn to_u8(value: f64) -> u8 {
    value.clamp(0.0, 255.0).round_ties_even() as u8
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn halves_round_up_on_both_sides_of_zero() {
        assert_eq!(round(2.5), 3.0);
        assert_eq!(round(-2.5), -2.0);
        assert_eq!(round(-2.51), -3.0);
        assert_eq!(round(0.49999999999999994), 0.0);
    }

    #[test]
    fn numbers_wrap_into_32_bits() {
        assert_eq!(to_int32(2_147_483_648.0), i32::MIN);
        assert_eq!(to_int32(-1.9), -1);
        assert_eq!(to_int32(TWO_TO_32 + 5.0), 5);
        assert_eq!(to_int32(f64::NAN), 0);
    }

    #[test]
    fn colour_halves_go_to_the_even_number() {
        assert_eq!(to_u8(0.5), 0);
        assert_eq!(to_u8(1.5), 2);
        assert_eq!(to_u8(-4.0), 0);
        assert_eq!(to_u8(300.0), 255);
    }
}
