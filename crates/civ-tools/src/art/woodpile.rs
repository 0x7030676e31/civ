//! The woodpile: cut logs stacked, seen from their ends or from the side.

use civ_content::facing::Facing;

use super::{
    canvas::{Canvas, LINE, Rgb},
    parts::{GRAIN, LOG, tuft},
};

/// Bark, darkest first.
const BARK: [Rgb; 3] = [[0x69, 0x4b, 0x50], [0x84, 0x62, 0x5a], [0xa5, 0x7f, 0x6a]];
/// Half the width of a log's cut end.
const ROUND: f64 = 5.6;

/// One log lying away from the viewer: its bark running back, then its cut end.
fn log_towards(canvas: &mut Canvas, (x, y): (f64, f64)) {
    // The length of it, going back up and to the right.
    let mut body = canvas.nothing();

    for back in 0..4 {
        let step = f64::from(back);

        body = body.or(&canvas.disc((x + step, y - step), ROUND, ROUND));
    }

    canvas.part(&body, BARK[1], LINE);
    canvas.fill(&body.without(&body.shifted(0, 1)), BARK[2]);
    canvas.fill(&body.without(&body.shifted(-1, 0)), BARK[0]);

    canvas.stamp(
        &CUT,
        (x as i32 - 5, y as i32 - 5),
        &[('b', BARK[0]), ('p', GRAIN[1]), ('w', GRAIN[2]), ('r', GRAIN[0])],
        Some(LINE),
    );
}

/// A cut end with its rings.
const CUT: [&str; 11] = [
    "...bbbbb...",
    ".bbpppppbb.",
    ".bpwwwwwpb.",
    "bpwwrrrwwpb",
    "bpwrwwwrwpb",
    "bpwrwrwrwpb",
    "bpwrwwwrppb",
    "bpwwrrrwppb",
    ".bpwwwwppb.",
    ".bbpppppbb.",
    "...bbbbb...",
];

fn ends() -> Canvas {
    let mut canvas = Canvas::new(42, 36, 0, false);
    let cast = canvas.disc((22.0, 31.0), 20.0, 4.0);

    canvas.shadow(&cast);

    // Back row first, then each row above rests on the one below.
    for (x, y) in [
        (7.0, 27.0),
        (19.0, 27.0),
        (31.0, 27.0),
        (13.0, 18.0),
        (25.0, 18.0),
        (19.0, 9.0),
    ] {
        log_towards(&mut canvas, (x, y));
    }

    tuft(&mut canvas, 0, 30);
    tuft(&mut canvas, 35, 30);

    canvas
}

/// A cut end seen at an angle, narrower than it is tall.
const SLANT: [&str; 11] = [
    "..bbb..", ".bpppb.", "bpwwwpb", "bwwrwwb", "bwrwrwb", "bwrdrwb", "bwrwrwb", "bwwrwwb", "bpwwwpb",
    ".bpppb.", "..bbb..",
];
/// The length of a log lying across the picture.
const LENGTH: f64 = 18.0;

/// One log lying across, its cut end on the left at `(x, y)` and its far end rounded off.
fn log_across(canvas: &mut Canvas, (x, y): (f64, f64), knot: f64) {
    let body = canvas
        .block(x, y - 5.5, LENGTH, 11.0)
        .or(&canvas.disc((x + LENGTH, y), 3.5, 5.5));

    canvas.part(&body, BARK[1], LINE);

    let top = y as i32 - 5;

    canvas.fill(&body.filter(|_, row| row <= top + 3), BARK[2]);
    canvas.fill(&body.filter(|_, row| row >= top + 7), BARK[0]);
    // A bright streak along the roll of the log, and splits in the bark.
    canvas.fill(
        &canvas.block(x + 5.0, y - 3.5, LENGTH - 7.0, 1.0).and(&body),
        GRAIN[0],
    );
    canvas.fill(&canvas.block(x + 6.0 + knot, y, 5.0, 1.0).and(&body), BARK[0]);
    canvas.fill(
        &canvas.block(x + 12.0 - knot, y + 2.0, 4.0, 1.0).and(&body),
        LOG[0],
    );

    canvas.stamp(
        &SLANT,
        (x as i32 - 3, top),
        &[
            ('b', BARK[0]),
            ('p', GRAIN[1]),
            ('w', GRAIN[2]),
            ('r', GRAIN[0]),
            ('d', BARK[1]),
        ],
        Some(LINE),
    );
}

/// The same pile from its side: three logs on the ground one behind another, two on those and one on top.
fn lengths(east: bool) -> Canvas {
    let mut canvas = Canvas::new(36, 40, 0, east);
    let cast = canvas.polygon(&[
        (2.0, 33.0),
        (12.0, 22.0),
        (34.0, 22.0),
        (34.0, 28.0),
        (25.0, 37.0),
        (5.0, 37.0),
    ]);

    canvas.shadow(&cast);

    // Farthest first: each step back goes up the picture and along it.
    for (x, y, knot) in [
        (13.0, 19.5, 1.0),
        (11.0, 15.5, 3.0),
        (9.0, 25.5, 2.0),
        (9.0, 10.5, 0.0),
        (7.0, 21.5, 1.0),
        (5.0, 31.5, 3.0),
    ] {
        log_across(&mut canvas, (x, y), knot);
    }

    tuft(&mut canvas, 26, 34);

    canvas
}

/// The one frame of a facing.
pub(super) fn paint(facing: Facing) -> Vec<Canvas> {
    let canvas = match facing {
        Facing::South | Facing::North => ends(),
        Facing::West => lengths(false),
        Facing::East => lengths(true),
    };

    vec![canvas.framed()]
}
