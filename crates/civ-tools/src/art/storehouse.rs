//! The storehouse: a log house under a steep shingled roof. The design is an image model's; this draws it on
//! the grid, every facing from the same logs, shingles and heights.

use civ_content::facing::Facing;

use super::{
    canvas::{Canvas, LINE, Rgb},
    parts::{LOG, SHINGLE, WOOD, lashing, log_end, log_wall, pole, shingles, slanted_log_wall, tuft, window},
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

/// A sack hanging from the hoist, which tells west from east.
const SACK: [&str; 9] = [
    "...t...", "..sSt..", "...t...", "..sSs..", ".sSSSt.", "sSSSSSt", "sSSSStt", "tsSSttt", ".ttttt.",
];

/// How far the far end of a turned building goes back: across, and up the picture.
const DEPTH: (f64, f64) = (11.0, 7.0);

/// A long side, seen with the way in to the west or the east. The far end, which is the back, shows going
/// away, so that the house has depth and still no door.
fn side(east: bool) -> Canvas {
    let mut canvas = Canvas::new(70, HEIGHT, 1, east);
    let (foot, eaves) = (f64::from(FOOT), f64::from(EAVES));
    // The near corner of the far end, and its far corner.
    let near = 51.0;
    let far = near + DEPTH.0;
    let ridge = (56.0, 9.0);

    ground(&mut canvas, 15.0, far);

    // The back gable, lit if the picture's left, shaded if its right.
    let end = canvas.polygon(&[
        (near, eaves),
        ridge,
        (far, eaves - DEPTH.1),
        (far, foot - DEPTH.1),
        (near, foot),
    ]);

    slanted_log_wall(&mut canvas, &end, (near, FOOT), DEPTH.1 / DEPTH.0, !east);

    let walls = canvas.block(16.0, eaves, near - 16.0, foot - eaves);

    log_wall(&mut canvas, &walls, FOOT);
    window(&mut canvas, 34, EAVES + 7, true);

    let roof = canvas.polygon(&[
        (15.0, ridge.1),
        ridge,
        (near + 1.0, eaves + 1.0),
        (9.0, eaves + 1.0),
    ]);

    // The dark under the eave, with the ends of the rafters.
    canvas.fill(&roof.shifted(0, 5).and(&walls), LOG[0]);

    for x in (19..48).step_by(7) {
        canvas.stamp(
            &["pp", "pb"],
            (x, EAVES + 2),
            &[('p', LOG[3]), ('b', LOG[1])],
            Some(LINE),
        );
    }

    corner(&mut canvas, 13);
    corner(&mut canvas, 48);

    for course in 0..3 {
        log_end(&mut canvas, 60, FOOT - 12 - course * 5);
    }

    shingles(
        &mut canvas,
        &roof,
        (9.0, eaves + 1.0),
        (near + 1.0, eaves + 1.0),
        true,
    );
    // The thickness of the roof along its near edge.
    canvas.fill(&roof.without(&roof.shifted(0, -2)), SHINGLE[0]);
    canvas.fill(
        &roof.shifted(0, -2).without(&roof.shifted(0, -3)).and(&roof),
        SHINGLE[3],
    );

    // The boards along both gables, and the far slope's edge going down behind.
    pole(&mut canvas, (15.0, ridge.1), (9.0, eaves), 2.6, false);
    pole(
        &mut canvas,
        (ridge.0, ridge.1),
        (near + 1.0, eaves + 1.0),
        3.0,
        false,
    );
    pole(
        &mut canvas,
        (ridge.0, ridge.1),
        (far + 2.0, eaves - DEPTH.1 + 1.0),
        3.0,
        false,
    );

    // The ridge log, its cut ends proud of the roof.
    let beam = canvas.block(13.0, ridge.1 - 3.0, ridge.0 - 11.0, 4.0);

    canvas.part(&beam, LOG[2], LINE);
    canvas.fill(&beam.filter(|_, y| y == ridge.1 as i32 - 3), LOG[3]);
    canvas.fill(&beam.filter(|_, y| y == ridge.1 as i32), LOG[1]);
    log_end(&mut canvas, 10, ridge.1 as i32 - 4);
    log_end(&mut canvas, 55, ridge.1 as i32 - 4);

    // The hoist: a beam out of the gable, a brace under it and the sack on its rope.
    pole(&mut canvas, (3.0, 38.0), (15.0, 38.0), 3.0, false);
    pole(&mut canvas, (8.0, 40.0), (15.0, 47.0), 2.0, false);
    lashing(&mut canvas, 3.0, 37.0, 3.0);
    canvas.stamp(&SACK, (1, 40), &GOODS_COLOURS[..3], Some(LINE));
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
