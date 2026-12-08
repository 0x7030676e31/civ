//! Things buildings are made of, shared so that every building and every facing agrees.

use super::canvas::{Canvas, LINE, Mask, Rgb};

/// Hide, darkest first.
pub(super) const FUR: [Rgb; 5] = [
    [0x5f, 0x3b, 0x40],
    [0x81, 0x56, 0x48],
    [0xa1, 0x75, 0x5a],
    [0xc2, 0x9a, 0x6e],
    [0xdc, 0xbd, 0x8a],
];
/// Pale scraped skin, darkest first.
pub(super) const CREAM: [Rgb; 4] = [
    [0x9a, 0x70, 0x6c],
    [0xc6, 0xa6, 0x91],
    [0xe3, 0xd1, 0xb6],
    [0xf2, 0xe8, 0xcd],
];
pub(super) const WOOD: [Rgb; 5] = [
    [0x4a, 0x2c, 0x3a],
    [0x6b, 0x4a, 0x4a],
    [0x8d, 0x67, 0x53],
    [0xb3, 0x8d, 0x66],
    [0xd9, 0xb8, 0x8b],
];
const ROPE: [Rgb; 3] = [[0x7a, 0x52, 0x48], [0xbd, 0x94, 0x6a], [0xf0, 0xd7, 0xa2]];
pub(super) const RED: [Rgb; 3] = [[0x8c, 0x2f, 0x40], [0xb4, 0x3f, 0x47], [0xd0, 0x60, 0x5a]];

/// How far each column of a ragged edge hangs, repeated along it.
pub(super) const TEETH: [i32; 10] = [1, 2, 0, 1, 0, 2, 1, 0, 0, 1];

/// A shape with tufts hanging under its lower edge. `phase` keeps neighbouring edges from matching.
pub(super) fn ragged(mask: &Mask, phase: i32, teeth: &[i32]) -> Mask {
    let edge = mask.without(&mask.shifted(0, -1));
    let mut out = mask.clone();

    for (x, y) in edge.pixels() {
        for below in 1..=teeth[(x + phase).rem_euclid(teeth.len() as i32) as usize] {
            out.add(x, y + below);
        }
    }

    out
}

/// A repeatable scatter for textures.
fn scatter(x: i32, y: i32, seed: u32) -> u32 {
    let mixed = (x as u32)
        .wrapping_mul(374761393)
        .wrapping_add((y as u32).wrapping_mul(668265263))
        .wrapping_add(seed.wrapping_mul(2147483647));
    let mixed = (mixed ^ (mixed >> 13)).wrapping_mul(1274126177);

    mixed ^ (mixed >> 16)
}

/// Where a colour sits on the hide ramp.
fn level_of(pixel: [u8; 4]) -> Option<usize> {
    FUR.iter().position(|colour| pixel[..3] == *colour)
}

/// An oval patch of a darker coat: middle in layout pixels, and half its width and height.
pub(super) type Patch = (f64, f64, f64, f64);

/// Shaggy hide: one flat tone, broad soft patches, then tufts combed down the slope. `tone` is 2 where lit
/// and 1 where not, and `lean` says which way the layout's slope runs.
pub(super) fn fur(canvas: &mut Canvas, mask: &Mask, tone: usize, lean: i32, seed: u32, patches: &[Patch]) {
    canvas.part(mask, FUR[tone + 1], LINE);
    // The lower edge falls away and the top edge catches light.
    canvas.fill(&mask.without(&mask.shifted(0, -3)), FUR[tone]);
    canvas.fill(&mask.without(&mask.shifted(0, 1)), FUR[(tone + 2).min(4)]);

    for &(x, y, half_width, half_height) in patches {
        let middle = canvas.x(x);
        let blob = mask.filter(|column, row| {
            let across = (f64::from(column) - middle) / half_width;
            let down = (f64::from(row) - y) / half_height;

            across * across + down * down <= 1.0
        });

        canvas.fill(&blob, FUR[tone]);
        canvas.fill(
            &blob.and(&blob.shifted(0, 1)).and(&blob.shifted(1, 0)),
            FUR[tone - 1],
        );
    }

    let lean = if canvas.mirrored { -lean } else { lean };

    for row in (0..canvas.height).step_by(3) {
        for column in (0..canvas.width).step_by(4) {
            let chance = scatter(column, row, seed);
            let x = column + (chance % 3) as i32 + (row / 3) % 2 * 2;
            let y = row + ((chance >> 3) % 2) as i32;
            let stroke = [(x, y), (x + lean, y + 1)];

            if !stroke.iter().all(|&(x, y)| mask.has(x, y) && mask.has(x, y + 1)) {
                continue;
            }

            let level = level_of(canvas.at(x, y)).unwrap_or(tone + 1);

            for (x, y) in stroke {
                canvas.dot(x, y, FUR[level.saturating_sub(1)]);
            }

            if (chance >> 7) % 2 == 1 {
                canvas.dot(x - lean, y, FUR[(level + 1).min(4)]);
            }
        }
    }
}

/// Moves hide pixels up or down their ramp, keeping the texture.
pub(super) fn relight(canvas: &mut Canvas, mask: &Mask, steps: i32) {
    for (x, y) in mask.pixels() {
        let pixel = canvas.at(x, y);

        if pixel[3] != u8::MAX {
            continue;
        }

        if let Some(level) = level_of(pixel) {
            canvas.dot(x, y, FUR[(level as i32 + steps).clamp(1, 4) as usize]);
        }
    }
}

/// A seam: thread along a line, with a cross stitch every third pixel.
pub(super) fn stitches(canvas: &mut Canvas, from: (f64, f64), to: (f64, f64), thread: Rgb, light: Rgb) {
    let (run, rise) = (to.0 - from.0, to.1 - from.1);
    let steps = run.abs().max(rise.abs()) as i32;
    let upright = rise.abs() > run.abs();
    let (side_x, side_y) = if upright { (1, 0) } else { (0, 1) };
    // A mirrored position names the right edge of its pixel.
    let nudge = if canvas.mirrored { 1.0 } else { 0.0 };

    for step in 0..=steps {
        let along = f64::from(step) / f64::from(steps);
        let x = (canvas.x(from.0 + run * along) - nudge) as i32;
        let y = (from.1 + rise * along) as i32;

        if step % 3 == 2 {
            canvas.dot(x - side_x, y - side_y, light);
            canvas.dot(x + side_x, y + side_y, thread);
        } else {
            canvas.dot(x, y, thread);
        }
    }
}

/// A round wooden pole, with its pale cut end if `cap`.
pub(super) fn pole(canvas: &mut Canvas, from: (f64, f64), to: (f64, f64), width: f64, cap: bool) {
    let mask = canvas.bar(from, to, width);

    canvas.part(&mask, WOOD[2], LINE);
    canvas.fill(&mask.without(&mask.shifted(1, 0)), WOOD[3]);
    canvas.fill(&mask.without(&mask.shifted(-1, 0)), WOOD[1]);

    if cap {
        let lowest = from.1.min(to.1) as i32 + 1;
        let top = mask.filter(|_, y| y <= lowest);

        canvas.fill(&top, WOOD[4]);
        canvas.fill(&top.without(&top.shifted(0, -1)), WOOD[3]);
    }
}

/// Cord wound round something.
pub(super) fn lashing(canvas: &mut Canvas, x: f64, y: f64, width: f64) {
    let mask = canvas.block(x, y, width, 2.0);

    canvas.part(&mask, ROPE[1], LINE);
    canvas.fill(&mask.filter(|x, y| (x + y) % 3 == 0), ROPE[2]);
    canvas.fill(&mask.filter(|x, y| (x + y) % 3 == 2), ROPE[0]);
}

/// A pale twisted rope lying on hide.
pub(super) fn rope(canvas: &mut Canvas, from: (f64, f64), to: (f64, f64)) {
    let mask = canvas.bar(from, to, 2.2);

    canvas.part(&mask, ROPE[2], FUR[0]);
    canvas.fill(&mask.filter(|_, y| y % 3 == 2), ROPE[1]);
}

/// A square painted on a skin, three pixels across.
pub(super) fn mark(canvas: &mut Canvas, x: f64, y: i32) {
    let left = canvas.x(x) as i32 - if canvas.mirrored { 3 } else { 0 };

    for down in 0..3 {
        for across in 0..3 {
            canvas.dot(left + across, y + down, RED[1]);
        }
    }

    canvas.dot(left, y, RED[2]);
    canvas.dot(left + 1, y, RED[2]);
    canvas.dot(left + 1, y + 2, RED[0]);
    canvas.dot(left + 2, y + 2, RED[0]);
}

const GRASS: [(char, Rgb); 3] = [
    ('d', [0x45, 0x61, 0x3f]),
    ('m', [0x87, 0x99, 0x5a]),
    ('l', [0xbc, 0xc1, 0x78]),
];

/// A few blades at the foot of something.
pub(super) fn tuft(canvas: &mut Canvas, x: i32, y: i32) {
    canvas.stamp(&["l...l", "m.l.m", ".mml.", ".dmm."], (x, y), &GRASS, None);
}
