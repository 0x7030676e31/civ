//! The colour of each kind of paving at a pixel of the world. `edge` is how far outside the paving the pixel
//! lies, negative within it. Ported from the web game.

use civ_core::rng::hash01;

pub(super) type Rgb = [u8; 3];

const DIRT: Rgb = [0xc8, 0x9d, 0x6a];
const DIRT_LIGHT: Rgb = [0xd9, 0xb4, 0x7e];
const DIRT_EDGE: Rgb = [0xa9, 0x82, 0x55];
const PEBBLE: Rgb = [0xe5, 0xd3, 0xad];

const GRAVEL: Rgb = [0xbc, 0xae, 0x98];
const GRAVEL_WARM: Rgb = [0xc4, 0xb6, 0xa0];
const GRAVEL_LIGHT: Rgb = [0xe0, 0xd6, 0xc4];
const GRAVEL_DARK: Rgb = [0x8f, 0x81, 0x6c];
const GRAVEL_EDGE: Rgb = [0x7d, 0x6f, 0x5b];
const GRAVEL_SHOULDER: Rgb = [0xa9, 0x9c, 0x88];
const GRAVEL_PALE: Rgb = [0xc9, 0xbc, 0xa6];

const COBBLES: [Rgb; 4] = [
    [0xa9, 0x9f, 0xa3],
    [0xb6, 0xac, 0xae],
    [0x9d, 0x93, 0x9c],
    [0xaa, 0xa2, 0x96],
];
const COBBLE_LIGHT: Rgb = [0xd3, 0xcb, 0xc8];
const COBBLE_SHADE: Rgb = [0x7c, 0x72, 0x7c];
const MORTAR: Rgb = [0x67, 0x5c, 0x6b];
const MOSS: Rgb = [0x5b, 0x8a, 0x4a];
const KERB: Rgb = [0x8a, 0x80, 0x8a];
const KERB_LIGHT: Rgb = [0xc0, 0xb8, 0xb8];

const PLANKS: [Rgb; 4] = [
    [0xad, 0x7b, 0x4f],
    [0xb9, 0x88, 0x57],
    [0xa0, 0x6f, 0x48],
    [0xb4, 0x82, 0x5a],
];
const PLANK_LIGHT: Rgb = [0xd1, 0xa5, 0x74];
const PLANK_GRAIN: Rgb = [0x8d, 0x5f, 0x3f];
const PLANK_SEAM: Rgb = [0x5e, 0x3a, 0x2c];
const NAIL: Rgb = [0x3f, 0x2a, 0x26];

const FLAGS: [Rgb; 4] = [
    [0xb5, 0xae, 0xaa],
    [0xc0, 0xb9, 0xb3],
    [0xa9, 0xa2, 0xa2],
    [0xb9, 0xb3, 0xa8],
];
const FLAG_LIGHT: Rgb = [0xdc, 0xd6, 0xcd];
const FLAG_SHADE: Rgb = [0x8b, 0x82, 0x86];
const FLAG_SEAM: Rgb = [0x62, 0x58, 0x64];

const EARTH: Rgb = [0xbd, 0x9e, 0x70];
const EARTH_SHADE: Rgb = [0xb2, 0x93, 0x66];
const EARTH_EDGE: Rgb = [0x9c, 0x80, 0x58];
const STONE: Rgb = [0xc2, 0xb6, 0xa0];
const STONE_SHADE: Rgb = [0x87, 0x7a, 0x6c];

fn one_of(colours: [Rgb; 4], tone: f64) -> Rgb {
    colours[((tone * 4.0) as usize).min(3)]
}

/// A paving stone: each pixel belongs to the nearest of a scatter of stone centres.
struct Sett {
    /// Almost as near to a second stone: the gap between them.
    gap: bool,
    tone: f64,
    /// How far towards the lower right the pixel lies from the middle of its stone.
    lean: f64,
}

fn sett((x, y): (i64, i64), cell: i64, seed: i64) -> Sett {
    let (column, row) = (x.div_euclid(cell), y.div_euclid(cell));
    let (mut near, mut next) = (f64::INFINITY, f64::INFINITY);
    let mut at = (0.0, 0.0, 0);

    for down in row - 1..=row + 1 {
        for across in column - 1..=column + 1 {
            let px = (across as f64 + 0.15 + hash01(across, down, seed) * 0.7) * cell as f64;
            let py = (down as f64 + 0.15 + hash01(across, down, seed + 1) * 0.7) * cell as f64;
            // Squashed a little, so that stones sit wider than high.
            let distance = libm::hypot((x as f64 + 0.5 - px) * 0.8, (y as f64 + 0.5 - py) * 1.15);

            if distance < near {
                next = near;
                near = distance;
                at = (px, py, down * 977 + across);
            } else if distance < next {
                next = distance;
            }
        }
    }

    Sett {
        gap: next - near < 0.75,
        tone: hash01(at.2, 7, seed + 2),
        lean: x as f64 + 0.5 - at.0 + (y as f64 + 0.5 - at.1),
    }
}

/// Which part of a little stone a pixel of gravel is, if any: lit, body or shaded.
fn pebble((x, y): (i64, i64), shoulder: bool) -> Option<Rgb> {
    let (column, row) = (x.div_euclid(7), y.div_euclid(5));

    if hash01(column, row, 71) < 0.3 {
        return None;
    }

    let dx = x - column * 7 - (hash01(column, row, 72) * 3.0) as i64;
    let dy = y - row * 5 - (hash01(column, row, 73) * 2.0) as i64;

    match (dx, dy) {
        (1..=2, 0) => Some(GRAVEL_LIGHT),
        (3, 1) | (1..=2, 2) => Some(GRAVEL_DARK),
        (0..=2, 1) => Some(if shoulder { GRAVEL } else { GRAVEL_WARM }),
        _ => None,
    }
}

fn cobbles((x, y): (i64, i64), edge: f64) -> Rgb {
    if edge > 0.0 {
        return if hash01(x >> 1, y >> 1, 13) > 0.8 {
            KERB
        } else {
            DIRT_EDGE
        };
    }

    // A kerb of larger, darker stones holds the cobbles in.
    let kerb = edge > -3.0;
    let stone = if kerb {
        sett((x, y), 9, 31)
    } else {
        sett((x, y), 6, 17)
    };

    if stone.gap {
        return if stone.tone > 0.94 && !kerb { MOSS } else { MORTAR };
    }

    // Each stone is lit from the upper left and shaded at the lower right.
    if stone.lean < -2.2 {
        if kerb { KERB_LIGHT } else { COBBLE_LIGHT }
    } else if stone.lean > 2.4 {
        COBBLE_SHADE
    } else if kerb {
        KERB
    } else {
        one_of(COBBLES, stone.tone)
    }
}

fn gravel((x, y): (i64, i64), edge: f64) -> Rgb {
    // A thin dark line where the road meets the grass.
    if edge > 0.0 {
        return GRAVEL_EDGE;
    }

    // The shoulders lie darker than the crown, in broad bands.
    let shoulder = edge > -3.0;

    if let Some(stone) = pebble((x, y), shoulder) {
        return stone;
    }

    if hash01(x, y, 24) > 0.955 {
        return GRAVEL_DARK;
    }

    let patch = hash01(x >> 3, y >> 3, 23);

    match (shoulder, patch) {
        (true, patch) if patch > 0.5 => GRAVEL,
        (true, _) => GRAVEL_SHOULDER,
        (false, patch) if patch > 0.55 => GRAVEL_PALE,
        (false, _) => GRAVEL_WARM,
    }
}

/// A road of some grade.
pub(super) fn road(grade: u8, (x, y): (i64, i64), edge: f64) -> Rgb {
    match grade {
        3.. => cobbles((x, y), edge),
        2 => gravel((x, y), edge),
        _ if edge > 0.0 => DIRT_EDGE,
        _ if hash01(x >> 1, y >> 1, 9) > 0.975 => PEBBLE,
        _ if edge < -3.0 => DIRT_LIGHT,
        _ => DIRT,
    }
}

/// Packed earth under a building.
pub(super) fn earth((x, y): (i64, i64), edge: f64) -> Rgb {
    if edge > -1.0 {
        EARTH_EDGE
    } else if hash01(x >> 2, y >> 2, 47) > 0.62 {
        EARTH_SHADE
    } else {
        EARTH
    }
}

/// The stones scattered along the rim of packed earth.
pub(super) fn edging((x, y): (i64, i64), edge: f64) -> Option<Rgb> {
    (edge < 0.5 && edge > -3.5 && hash01(x >> 2, y >> 1, 31) > 0.74)
        .then(|| if y.rem_euclid(2) == 1 { STONE_SHADE } else { STONE })
}

fn flags((x, y): (i64, i64), edge: f64) -> Rgb {
    let row = y.div_euclid(8);
    let across = x + row.rem_euclid(2) * 5 + (hash01(row, 5, 59) * 4.0) as i64;
    let column = across.div_euclid(11);
    let (lx, ly) = (across.rem_euclid(11), y.rem_euclid(8));

    if edge > -1.2 {
        FLAG_SEAM
    } else if ly == 7 || lx == 10 {
        if ly == 7 && hash01(column, row, 61) > 0.9 {
            MOSS
        } else {
            FLAG_SEAM
        }
    } else if ly == 0 || lx == 0 {
        FLAG_LIGHT
    } else if ly == 6 || lx == 9 || hash01(across >> 1, y >> 1, 67) > 0.965 {
        // The shaded side, and the odd chip or crack.
        FLAG_SHADE
    } else {
        one_of(FLAGS, hash01(column, row, 53))
    }
}

fn planks((x, y): (i64, i64), edge: f64) -> Rgb {
    let row = y.div_euclid(5);
    let across = x + (hash01(row, 3, 61) * 21.0) as i64;
    let column = across.div_euclid(21);
    let (lx, ly) = (across.rem_euclid(21), y.rem_euclid(5));

    if edge > -1.2 || ly == 4 || lx == 0 {
        PLANK_SEAM
    } else if (lx == 2 || lx == 18) && ly == 2 {
        // Nails near both ends of each board.
        NAIL
    } else if ly == 0 {
        PLANK_LIGHT
    } else if hash01(across >> 2, y, 83) > 0.8 {
        // Grain runs along the board in streaks.
        PLANK_GRAIN
    } else {
        one_of(PLANKS, hash01(column, row, 67))
    }
}

/// A timber floor or stone flags.
pub(super) fn floor(grade: u8, at: (i64, i64), edge: f64) -> Rgb {
    if grade >= 3 {
        flags(at, edge)
    } else {
        planks(at, edge)
    }
}
