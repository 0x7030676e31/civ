//! The storehouse: a log house under a steep shingled roof. The design is an image model's; this draws it on
//! the grid, every facing from the same logs, shingles and heights.

use civ_content::facing::Facing;

use super::{
    canvas::{Canvas, LINE, Rgb},
    parts::{LOG, SHINGLE, WOOD, lashing, log_end, log_wall, pole, shingles, tuft, window},
};

const HEIGHT: i32 = 58;
/// The foot of the walls and where they meet the eaves, the same in every facing.
const FOOT: i32 = 54;
const EAVES: i32 = 34;
/// The middle of the front and back.
const MIDDLE: f64 = 30.0;

const DARK: [Rgb; 2] = [[0x2c, 0x12, 0x29], [0x44, 0x1f, 0x35]];

/// Goods seen through the open door: two sacks and a barrel.
const GOODS: [&str; 11] = [
    "......bbbbbb....",
    ".....bwwwwwwb...",
    "..t..mmmmmmmm...",
    ".sSs.bhhwwhhb...",
    "..t..bhhwwhhb...",
    ".sSs.mmmmmmmm.t.",
    "sSSSsbhhwwhhbsSs",
    "SSSSSbhhwwhhb.t.",
    "SSSStmmmmmmmmsSs",
    "sSSttbhhwwhhbSSt",
    ".ttt..bbbbbb.ttt",
];
const GOODS_COLOURS: [(char, Rgb); 7] = [
    ('s', [0xe3, 0xd1, 0xb6]),
    ('S', [0xf2, 0xe8, 0xcd]),
    ('t', [0xc6, 0xa6, 0x91]),
    ('b', [0x6b, 0x4a, 0x4a]),
    ('h', [0xa1, 0x75, 0x5a]),
    ('w', [0xc2, 0x9a, 0x6e]),
    ('m', [0x4a, 0x2c, 0x3a]),
];

/// The shadow on the ground under walls from `left` to `right`.
fn ground(canvas: &mut Canvas, left: f64, right: f64) {
    let foot = f64::from(FOOT);
    let cast = canvas.polygon(&[
        (left, foot - 3.0),
        (right, foot - 3.0),
        (right + 4.0, foot + 1.0),
        (right, foot + 3.0),
        (left, foot + 3.0),
        (left - 3.0, foot),
    ]);

    canvas.shadow(&cast);
}

/// Cut log ends stacked at a corner of the walls.
fn corner(canvas: &mut Canvas, x: i32) {
    for course in 0..4 {
        log_end(canvas, x, FOOT - 5 - course * 5);
    }
}

/// The front, with the open door, or the closed back.
fn end(door: bool) -> Canvas {
    let mut canvas = Canvas::new(60, HEIGHT, 0, false);

    ground(&mut canvas, 8.0, 52.0);

    let walls = canvas.polygon(&[
        (MIDDLE, 13.0),
        (50.0, f64::from(EAVES)),
        (50.0, f64::from(FOOT)),
        (10.0, f64::from(FOOT)),
        (10.0, f64::from(EAVES)),
    ]);

    log_wall(&mut canvas, &walls, FOOT);

    if door {
        let hole = canvas.block(20.0, 39.0, 20.0, f64::from(FOOT) - 39.0);

        canvas.part(&hole, DARK[1], LINE);
        canvas.fill(&hole.filter(|_, y| y < 43), DARK[0]);
        canvas.stamp(&GOODS, (22, FOOT - 12), &GOODS_COLOURS, Some(LINE));

        // The posts and the lintel of the door.
        for x in [18.0, 42.0] {
            pole(&mut canvas, (x, 38.0), (x, f64::from(FOOT)), 3.0, false);
        }

        let lintel = canvas.block(15.0, 37.0, 30.0, 3.0);

        canvas.part(&lintel, WOOD[3], LINE);
        canvas.fill(&lintel.filter(|_, y| y == 39), WOOD[2]);
    }

    window(&mut canvas, 27, 25, false);

    // The shadow the roof throws on the wall.
    let left = [(MIDDLE, 4.0), (3.0, 31.0), (10.0, 39.0), (MIDDLE, 20.0)];
    let right = left.map(|(x, y)| (2.0 * MIDDLE - x, y));
    let left_roof = canvas.polygon(&left);
    let right_roof = canvas.polygon(&right);
    let under = left_roof.or(&right_roof).shifted(0, 2).and(&walls);

    canvas.wash(&under, LOG[0], 255);
    corner(&mut canvas, 8);
    corner(&mut canvas, 47);

    shingles(&mut canvas, &right_roof, (60.0 - 3.0, 32.0), (MIDDLE, 5.0), false);
    shingles(&mut canvas, &left_roof, (3.0, 32.0), (MIDDLE, 5.0), true);

    // The boards along the gable's edges, and the end of the ridge log.
    for (from, to) in [((MIDDLE, 6.0), (4.0, 32.0)), ((MIDDLE, 6.0), (56.0, 32.0))] {
        pole(&mut canvas, from, to, 2.2, false);
    }

    log_end(&mut canvas, 28, 2);

    for x in [2, 53] {
        log_end(&mut canvas, x, 30);
    }

    tuft(&mut canvas, 11, FOOT - 1);
    tuft(&mut canvas, 45, FOOT - 1);

    canvas
}

/// A lantern hanging from a bracket at the doorway end, lit: it tells west from east.
const LANTERN: [&str; 9] = [
    "...i...", "..iii..", ".iyyyi.", ".iyYyi.", ".iyYyi.", ".iyYyi.", ".iyyyi.", "..iii..", "...i...",
];
const LANTERN_COLOURS: [(char, Rgb); 3] = [
    ('i', [0x3a, 0x36, 0x44]),
    ('y', [0xe0, 0x7a, 0x2c]),
    ('Y', [0xfc, 0xd0, 0x58]),
];

/// A long side, seen with the way in to the west or the east.
fn side(east: bool) -> Canvas {
    let mut canvas = Canvas::new(70, HEIGHT, 1, east);

    ground(&mut canvas, 15.0, 62.0);

    let walls = canvas.block(16.0, f64::from(EAVES), 44.0, f64::from(FOOT - EAVES));

    log_wall(&mut canvas, &walls, FOOT);
    window(&mut canvas, 42, EAVES + 6, true);

    let roof = canvas.polygon(&[
        (15.0, 10.0),
        (61.0, 10.0),
        (66.0, f64::from(EAVES) + 1.0),
        (10.0, f64::from(EAVES) + 1.0),
    ]);

    canvas.fill(&roof.shifted(0, 3).and(&walls), LOG[0]);
    corner(&mut canvas, 13);
    corner(&mut canvas, 58);
    shingles(
        &mut canvas,
        &roof,
        (10.0, f64::from(EAVES) + 1.0),
        (66.0, f64::from(EAVES) + 1.0),
        true,
    );
    canvas.fill(&roof.filter(|_, y| y == EAVES), SHINGLE[3]);
    // The end of the roof away from the light, which is the picture's right whichever way it faces.
    canvas.fill(&roof.without(&roof.shifted(-4, 0)), SHINGLE[0]);

    // The ridge log, its cut ends proud of the roof.
    let ridge = canvas.block(13.0, 7.0, 50.0, 4.0);

    canvas.part(&ridge, LOG[2], LINE);
    canvas.fill(&ridge.filter(|_, y| y == 7), LOG[3]);
    canvas.fill(&ridge.filter(|_, y| y == 10), LOG[1]);
    log_end(&mut canvas, 10, 6);
    log_end(&mut canvas, 61, 6);

    // The bracket: a beam out of the gable with a brace under it, and the lantern on its chain.
    pole(&mut canvas, (3.0, 37.0), (15.0, 37.0), 3.0, false);
    pole(&mut canvas, (8.0, 39.0), (15.0, 46.0), 2.0, false);
    lashing(&mut canvas, 3.0, 36.0, 3.0);
    canvas.stamp(&LANTERN, (1, 38), &LANTERN_COLOURS, Some(LINE));
    tuft(&mut canvas, 20, FOOT - 1);

    canvas
}

/// The one frame of a facing.
pub(super) fn paint(facing: Facing) -> Vec<Canvas> {
    let canvas = match facing {
        Facing::South => end(true),
        Facing::North => end(false),
        Facing::West => side(false),
        Facing::East => side(true),
    };

    vec![canvas.framed()]
}
