//! The cloud over everything not yet seen: ragged heaps lit from above, in a few flat shades, one to a square
//! of the unknown and spreading well past it.

use super::canvas::Canvas;

const WIDTH: i32 = 352;
const HEIGHT: i32 = 304;
/// How many different heaps there are. The more, the less the cloud shows its pieces when seen from far.
const HEAPS: usize = 20;

/// A number from 0 to 1 for a point of a grid.
fn grain(x: i32, y: i32, seed: i32) -> f64 {
    let mixed =
        (x.wrapping_mul(374_761_393) ^ y.wrapping_mul(668_265_263) ^ seed.wrapping_mul(1_274_126_177))
            .wrapping_mul(1_103_515_245);

    f64::from((mixed >> 8) & 0xffff) / 65_535.0
}

/// Smooth noise from -1 to 1, with detail down to about a third of `size`.
fn ragged(x: f64, y: f64, size: f64, seed: i32) -> f64 {
    let at = |scale: f64| {
        let (x, y) = (x / scale, y / scale);
        let (column, row) = (x.floor(), y.floor());
        let ease = |t: f64| t * t * (3.0 - 2.0 * t);
        let (across, down) = (ease(x - column), ease(y - row));
        let (column, row) = (column as i32, row as i32);
        let mix = |a: f64, b: f64, t: f64| a + (b - a) * t;
        let top = mix(grain(column, row, seed), grain(column + 1, row, seed), across);
        let low = mix(
            grain(column, row + 1, seed),
            grain(column + 1, row + 1, seed),
            across,
        );

        mix(top, low, down) * 2.0 - 1.0
    };

    (at(size) + at(size / 2.0) * 0.5 + at(size / 4.0) * 0.25) / 1.75
}

/// One heap: a body and two lobes of their own size and place, so that no two are of one shape.
fn heap(index: usize) -> Canvas {
    let mut canvas = Canvas::new(WIDTH, HEIGHT, 0, false);
    let seed = 71 + index as i32 * 13;
    let roll = |salt: i32| grain(index as i32, salt, 977);
    let body = (104.0 + roll(1) * 40.0, 92.0 + roll(2) * 34.0);
    let lobes: [(f64, f64, f64, f64); 2] = std::array::from_fn(|lobe| {
        let at = lobe as i32 * 10;

        (
            (roll(3 + at) - 0.5) * 120.0,
            (roll(4 + at) - 0.5) * 70.0,
            62.0 + roll(5 + at) * 44.0,
            54.0 + roll(6 + at) * 36.0,
        )
    });

    for y in 0..HEIGHT {
        for x in 0..WIDTH {
            let (px, py) = (
                f64::from(x) + 0.5 - f64::from(WIDTH) / 2.0,
                f64::from(y) + 0.5 - f64::from(HEIGHT) / 2.0,
            );
            let near =
                |(cx, cy, wide, high): (f64, f64, f64, f64)| ((px - cx) / wide).hypot((py - cy) / high);
            let reach = lobes
                .iter()
                .map(|&lobe| near(lobe))
                .fold(near((0.0, 0.0, body.0, body.1)), f64::min);
            let away = reach + ragged(f64::from(x), f64::from(y), 52.0, seed) * 0.28;
            let solid = ((1.0 - away) * 2.6).clamp(0.0, 1.0);
            let alpha = ((solid * 6.0).round() * 255.0 / 6.0) as u8;

            if alpha == 0 {
                continue;
            }

            let lit = 1.0 - f64::from(y) / f64::from(HEIGHT)
                + ragged(f64::from(x) + 180.0, f64::from(y), 36.0, seed + 5) * 0.35;
            let lit = (lit.max(0.0) * 4.0).round() / 4.0;
            let shade = |base: f64, gain: f64| (base + lit * gain).min(255.0) as u8;
            let at = (y * WIDTH + x) as usize * 4;

            canvas.rgba[at..at + 4].copy_from_slice(&[
                shade(150.0, 62.0),
                shade(150.0, 64.0),
                shade(172.0, 60.0),
                alpha,
            ]);
        }
    }

    canvas
}

pub(super) fn heaps() -> Vec<Canvas> {
    (0..HEAPS).map(heap).collect()
}

/// A square of the thick of it, where the unknown runs deep.
pub(super) fn thick() -> Canvas {
    let mut canvas = Canvas::new(128, 128, 0, false);

    for pixel in canvas.rgba.as_chunks_mut::<4>().0 {
        *pixel = [0xa9, 0xab, 0xc4, 0xff];
    }

    canvas
}
