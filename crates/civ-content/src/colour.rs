/// Red, green and blue from 0 to 255, in floating point so that colours can be blended.
pub type Rgb = [f64; 3];

/// A colour written as `0xrrggbb`.
pub const fn hex(value: u32) -> Rgb {
    [
        ((value >> 16) & 255) as f64,
        ((value >> 8) & 255) as f64,
        (value & 255) as f64,
    ]
}
