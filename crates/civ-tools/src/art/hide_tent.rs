//! The hide tent: two shaggy hides over crossed poles. The design is an image model's; this draws it on the
//! grid. Every facing uses the same heights, parts and colours.

use civ_content::facing::Facing;

use super::{
    canvas::{Canvas, LINE, Mask, Rgb},
    parts::{
        CREAM, FIRE, FLAMES, FUR, RED, TEETH, WOOD, fur, lashing, mark, pole, ragged, relight, rope,
        stitches, tuft,
    },
};

/// Frames of the fire inside and of the cloth on the skull pole.
pub(super) const FRAMES: usize = 4;

const HEIGHT: i32 = 55;
/// Rows of the ridge and of the hem, the same in every facing so the tent stands equally tall from all sides.
const APEX: f64 = 8.0;
const FLOOR: f64 = 47.0;
/// The middle of the front and back layouts.
const MIDDLE: f64 = 31.0;

const HOLLOW: [Rgb; 3] = [[0x2c, 0x12, 0x29], [0x44, 0x1f, 0x35], [0x77, 0x32, 0x38]];
const HEARTH: [(char, Rgb); 2] = [('h', [0xc1, 0xbb, 0xb6]), ('m', [0x98, 0x97, 0x9a])];

/// The front, with the way in, or the closed back.
fn end(door: bool, frame: usize) -> Canvas {
    let mut canvas = Canvas::new(62, HEIGHT, 0, false);

    ground(&mut canvas, [5.0, 12.0, 52.0, 58.0], [13.0, 49.0]);

    for (top, foot) in [(14.0, 9.5), (48.0, 52.5)] {
        pole(&mut canvas, (top, 37.0), (foot, 52.0), 3.6, false);
        lashing(&mut canvas, f64::trunc(foot) - 1.0, 43.0, 5.0);
    }

    let wall = canvas.polygon(&[
        (MIDDLE, 17.0),
        (51.0, FLOOR - 3.0),
        (50.0, FLOOR - 1.0),
        (12.0, FLOOR - 1.0),
        (11.0, FLOOR - 3.0),
    ]);
    let wall = ragged(&wall, 3, &[1, 1, 0, 0, 1, 2, 1, 0, 0, 0, 1]);
    let left = [
        (MIDDLE + 1.0, APEX - 1.0),
        (7.0, 35.0),
        (6.0, 40.0),
        (11.0, 43.0),
        (MIDDLE, 23.0),
        (MIDDLE + 1.0, 22.0),
    ];
    let right = left.map(|(x, y)| (2.0 * MIDDLE - x, y));
    let left_hide = ragged(&canvas.polygon(&left), 0, &TEETH);
    let right_hide = ragged(&canvas.polygon(&right), 4, &TEETH);

    skin_wall(&mut canvas, &wall, &left_hide.or(&right_hide));

    if door {
        doorway(&mut canvas, &wall, frame);

        for (x, y) in [(18.0, 40), (23.0, 34), (36.0, 34), (41.0, 40)] {
            mark(&mut canvas, x, y);
        }
    } else {
        stitches(
            &mut canvas,
            (MIDDLE - 0.5, 29.0),
            (MIDDLE - 0.5, FLOOR - 1.0),
            CREAM[0],
            CREAM[0],
        );

        for (x, y) in [(19.0, 39), (24.0, 34), (35.0, 34), (40.0, 40), (29.0, 40)] {
            mark(&mut canvas, x, y);
        }
    }

    fur(
        &mut canvas,
        &right_hide,
        1,
        1,
        11,
        &[(45.0, 29.0, 4.0, 4.0), (36.0, 17.0, 2.5, 2.0)],
    );
    fur(&mut canvas, &left_hide, 2, -1, 5, &[(13.0, 37.0, 3.0, 3.0)]);
    swell(&mut canvas, &right, -1);
    swell(&mut canvas, &left, 1);
    stitches(&mut canvas, (12.0, 37.0), (28.0, 20.0), LINE, FUR[4]);
    stitches(&mut canvas, (50.0, 37.0), (34.0, 20.0), LINE, FUR[3]);

    pole(&mut canvas, (25.0, 2.0), (33.5, 13.0), 3.0, true);
    pole(&mut canvas, (37.0, 2.0), (28.5, 13.0), 3.0, true);
    lashing(&mut canvas, 28.0, 9.0, 6.0);
    rope(&mut canvas, (24.5, 17.0), (32.5, 24.5));
    rope(&mut canvas, (37.5, 17.0), (29.5, 24.5));
    tuft(&mut canvas, 20, FLOOR as i32 + 1);

    canvas
}

/// The shadow on the ground and the dark under the hem.
fn ground(canvas: &mut Canvas, [left, foot_left, foot_right, right]: [f64; 4], under: [f64; 2]) {
    let cast = canvas.polygon(&[
        (left + 3.0, FLOOR - 2.0),
        (right - 4.0, FLOOR - 2.0),
        (right, FLOOR + 2.0),
        (foot_right, FLOOR + 5.0),
        (foot_left, FLOOR + 5.0),
        (left, FLOOR + 2.0),
    ]);
    let under = canvas.block(under[0], FLOOR - 4.0, under[1] - under[0], 5.0);

    canvas.shadow(&cast);
    canvas.wash(&under, LINE, 120);
}

/// The pale skin closing an end, with its folds and the shadow of the roof on it.
fn skin_wall(canvas: &mut Canvas, wall: &Mask, roof: &Mask) {
    canvas.part(wall, CREAM[2], LINE);
    canvas.fill(&wall.filter(|x, _| x < MIDDLE as i32 - 4), CREAM[3]);

    for (top, foot) in [(19.0, 16.0), (43.0, 46.0)] {
        let fold = canvas.bar((top, 33.0), (foot, FLOOR), 1.4).and(wall);

        canvas.fill(&fold, CREAM[1]);
    }

    canvas.fill(&wall.filter(|_, y| y >= FLOOR as i32 - 1), CREAM[1]);
    canvas.fill(&roof.shifted(0, 3).and(wall), CREAM[1]);
    canvas.fill(&roof.shifted(0, 1).and(wall), CREAM[0]);
}

/// The way in: darkness, a fire burning within, and the two flaps turned back.
fn doorway(canvas: &mut Canvas, wall: &Mask, frame: usize) {
    let hole = canvas.polygon(&[(MIDDLE, 28.0), (MIDDLE + 7.0, FLOOR), (MIDDLE - 7.0, FLOOR)]);

    canvas.part(&hole, HOLLOW[1], LINE);
    canvas.fill(&hole.filter(|_, y| y < 34), HOLLOW[0]);

    let glow = hole.filter(|x, y| {
        let across = (f64::from(x) - MIDDLE + 0.5) / 6.0;
        let down = f64::from(y) - FLOOR;

        across * across + down * down / 90.0 <= 1.0
    });

    canvas.fill(&glow, HOLLOW[2]);

    let (middle, floor) = (MIDDLE as i32, FLOOR as i32);

    canvas.stamp(
        &FLAMES[(frame + 2) % FRAMES],
        (middle - 3, floor - 7),
        &FIRE,
        None,
    );

    for x in (middle - 5..middle + 5).step_by(3) {
        canvas.stamp(&["hm"], (x, floor - 1), &HEARTH, None);
    }

    for side in [-1.0, 1.0] {
        let flap = canvas
            .polygon(&[
                (MIDDLE + side * 0.5, 28.0),
                (MIDDLE + side * 10.0, FLOOR - 1.0),
                (MIDDLE + side * 6.0, FLOOR - 1.0),
            ])
            .and(wall);
        let edge = flap
            .shifted(side as i32, 0)
            .without(&flap)
            .and(wall)
            .without(&hole);

        canvas.fill(&flap, CREAM[3]);
        canvas.fill(&edge, CREAM[0]);
    }

    for y in [35, 39, 43] {
        canvas.dot(middle - 7 - (y - 35) / 2, y, LINE);
    }
}

/// The thickness of one roof hide: a swell along its middle and a rolled lip over the wall. `side` is 1 for
/// the left hide and -1 for the right.
fn swell(canvas: &mut Canvas, outline: &[(f64, f64)], side: i32) {
    let hide = canvas.polygon(outline);
    let reach = f64::from(side);
    let ridge = canvas.bar((MIDDLE - reach * 5.0, 14.0), (MIDDLE - reach * 22.0, 36.0), 3.0);

    relight(canvas, &hide.and(&ridge), 1);
    relight(canvas, &hide.without(&hide.shifted(-side * 2, -2)), -1);
}

/// A long side, seen with the way in to the west or the east.
fn side(east: bool, frame: usize) -> Canvas {
    // The antlers reach the edge of the layout, so it needs a column for their outline on each side.
    let mut canvas = Canvas::new(70, HEIGHT, 1, east);
    let lean = if east { 1 } else { -1 };

    ground(&mut canvas, [10.0, 14.0, 60.0, 66.0], [18.0, 55.0]);

    for (top, foot) in [(21.0, 17.5), (47.0, 49.0)] {
        pole(&mut canvas, (top, 30.0), (foot, 52.0), 3.6, false);
    }

    // The far end first: the long hide laps over its near edge.
    far_end(&mut canvas, east);

    let wall = canvas.polygon(&[
        (23.0, 11.0),
        (48.0, 11.0),
        (50.0, 43.0),
        (49.0, FLOOR - 2.0),
        (18.0, FLOOR - 2.0),
        (17.0, 43.0),
    ]);
    let wall = ragged(&wall, 2, &TEETH);

    fur(
        &mut canvas,
        &wall,
        2,
        lean,
        23,
        &[
            (26.0, 26.0, 4.0, 5.0),
            (43.0, 35.0, 5.0, 4.0),
            (38.0, 20.0, 3.0, 3.0),
        ],
    );

    // Stretched over its poles: swelling between the seams and falling away towards the ground.
    for (from, to, steps) in [
        ((27.0, 16.0), (22.0, 44.0), 1),
        ((38.0, 16.0), (38.0, 44.0), 1),
        ((46.0, 16.0), (50.0, 44.0), -1),
        ((33.0, 16.0), (31.0, 44.0), -1),
        ((44.0, 16.0), (47.0, 44.0), -1),
    ] {
        let band = canvas.bar(from, to, 3.0).and(&wall);

        relight(&mut canvas, &band, steps);
    }

    relight(&mut canvas, &wall.filter(|_, y| y >= 41), -1);
    // The thickness of the two end hides: lit on the picture's left, shaded on its right.
    relight(&mut canvas, &wall.without(&wall.shifted(3, 0)), 1);
    relight(&mut canvas, &wall.without(&wall.shifted(-3, 0)), -1);
    stitches(&mut canvas, (31.0, 17.0), (28.0, 45.0), LINE, FUR[4]);
    stitches(&mut canvas, (42.0, 17.0), (45.0, 45.0), LINE, FUR[4]);

    for (x, y) in [(22.0, 36), (33.0, 37), (39.0, 37), (45.0, 36), (36.0, 25)] {
        mark(&mut canvas, x, y);
    }

    ridge(&mut canvas, &wall, lean);
    tuft(&mut canvas, 32, FLOOR as i32 + 1);
    skull_pole(&mut canvas, 10, 53, frame);

    canvas
}

/// The closed back of the tent, going away from the viewer at the far end: the same pale skin, seam and marks
/// as on the back view, under the thick edge of the roof hide. It is lit when it is on the picture's left.
fn far_end(canvas: &mut Canvas, east: bool) {
    let ridge = (48.0, 11.0);
    let back = (64.0, 39.0);
    let near = (48.0, FLOOR - 2.0);
    let skin = canvas.polygon(&[ridge, back, (back.0 - 1.0, back.1 + 2.0), near]);
    let skin = ragged(&skin, 5, &TEETH);
    let (face, fold) = if east {
        (CREAM[3], CREAM[1])
    } else {
        (CREAM[2], CREAM[0])
    };

    canvas.part(&skin, face, LINE);
    stitches(canvas, (53.0, 24.0), (57.0, 41.0), fold, fold);
    mark(canvas, 52.0, 34);
    mark(canvas, 58.0, 35);

    let hide = canvas.polygon(&[
        ridge,
        (back.0 + 2.0, back.1 - 1.0),
        (back.0 - 1.0, back.1 + 1.0),
        (48.0, 18.0),
    ]);
    let hide = ragged(&hide, 2, &[1, 0, 1, 0, 0, 1, 0, 0, 1, 0]);

    canvas.fill(&hide.shifted(0, 2).and(&skin), fold);
    fur(canvas, &hide, if east { 2 } else { 1 }, 1, 31, &[]);
    pole(canvas, (back.0 - 2.0, 36.0), (back.0, 46.0), 3.2, false);
}

/// The hide folded over the ridge, and the crossed poles of both ends.
fn ridge(canvas: &mut Canvas, wall: &Mask, lean: i32) {
    let fold = canvas.polygon(&[(21.0, 9.0), (49.0, 9.0), (50.0, 15.0), (20.0, 15.0)]);
    let fold = ragged(&fold, 6, &[1, 2, 1, 0, 0, 1, 0, 1, 2, 0]);

    canvas.fill(&fold.shifted(0, 2).and(wall), FUR[1]);
    fur(canvas, &fold, 2, lean, 41, &[]);
    canvas.fill(&fold.filter(|_, y| y <= 10), FUR[4]);

    for end in [25.0, 47.0] {
        pole(canvas, (end - 5.0, 2.0), (end + 2.0, 13.0), 2.8, true);
        pole(canvas, (end + 5.0, 2.0), (end - 2.0, 13.0), 2.8, true);
        lashing(canvas, end - 2.0, 8.0, 4.0);
    }
}

/// The left half of the antlered skull; the right is its mirror image.
const HEAD: [&str; 16] = [
    "..a.......",
    "..a..a....",
    "a.a..a....",
    "aa.A.a....",
    ".aAA.A....",
    "..AAAA....",
    "....AAA...",
    ".....AAA..",
    "......AAss",
    "....eessss",
    ".....eskks",
    "......skks",
    ".......sss",
    ".......ssk",
    "........ss",
    "........tt",
];
const HEAD_COLOURS: [(char, Rgb); 6] = [
    ('a', WOOD[3]),
    ('A', WOOD[2]),
    ('s', [0xf0, 0xe6, 0xcb]),
    ('t', [0xcb, 0xbb, 0xa9]),
    ('e', [0xcb, 0xbb, 0xa9]),
    ('k', LINE),
];

/// The red cloth, still and stirred.
const CLOTH: [[&str; 17]; 2] = [
    [
        "dmmml.", "dmmml.", "dmmml.", "dmmml.", "dmmml.", "dmmml.", "dmmml.", "dmmml.", "dmmml.", "dmmml.",
        "dmmml.", "dmm.l.", "dm..l.", ".m..l.", ".m....", ".d....", "......",
    ],
    [
        "dmmml.", "dmmml.", "dmmml.", "dmmml.", "dmmml.", "dmmml.", "dmmml.", "dmmml.", "dmmml.", ".dmmml",
        ".dmmml", ".dmm.l", ".dm..l", "..m..l", "..m...", "..d...", "......",
    ],
];

/// The mark at the end the way in is on, which tells west from east. `x` is its middle, `y` its foot.
fn skull_pole(canvas: &mut Canvas, x: i32, y: i32, frame: usize) {
    let (middle, foot) = (f64::from(x), f64::from(y));
    let cast = canvas.polygon(&[
        (middle - 3.0, foot - 1.0),
        (middle + 7.0, foot - 1.0),
        (middle + 7.0, foot + 1.0),
        (middle - 3.0, foot + 1.0),
    ]);

    canvas.shadow(&cast);
    pole(canvas, (middle, foot - 36.0), (middle, foot), 4.0, false);
    canvas.stamp(
        &CLOTH[frame / 2],
        (x - 5, y - 28),
        &[('d', RED[0]), ('m', RED[1]), ('l', RED[2])],
        Some(LINE),
    );
    lashing(canvas, middle - 3.0, foot - 29.0, 6.0);
    lashing(canvas, middle - 2.0, foot - 12.0, 4.0);

    let head: Vec<String> = HEAD
        .iter()
        .map(|half| half.chars().chain(half.chars().rev()).collect())
        .collect();
    let head: Vec<&str> = head.iter().map(String::as_str).collect();

    canvas.stamp(&head, (x - 10, y - 46), &HEAD_COLOURS, Some(LINE));
}

/// Every frame of one facing.
pub(super) fn paint(facing: Facing) -> Vec<Canvas> {
    (0..FRAMES)
        .map(|frame| match facing {
            Facing::South => end(true, frame),
            Facing::North => end(false, frame),
            Facing::West => side(false, frame),
            Facing::East => side(true, frame),
        })
        .map(|canvas| canvas.framed())
        .collect()
}
