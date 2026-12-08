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

fn lengths(east: bool) -> Canvas {
    let mut canvas = Canvas::new(24, 38, 0, east);
    let cast = canvas.disc((13.0, 34.0), 11.0, 3.0);

    canvas.shadow(&cast);

    // Five logs one on another, the cut ends at the side the way in is on.
    for (course, nudge) in [0.0, 1.0, 0.0, 1.0, 0.0].into_iter().enumerate() {
        let top = 28.0 - 6.0 * course as f64;
        let body = canvas.block(5.0 + nudge, top, 15.0, 6.0);

        canvas.part(&body, BARK[1], LINE);
        canvas.fill(&body.filter(|_, y| y == top as i32), BARK[2]);
        canvas.fill(&body.filter(|_, y| y >= top as i32 + 4), BARK[0]);
        // A knot and a split in the bark.
        canvas.fill(&canvas.block(10.0 + 2.0 * nudge, top + 2.0, 4.0, 1.0), BARK[0]);
        canvas.fill(&canvas.block(16.0 - nudge, top + 1.0, 2.0, 1.0), LOG[0]);

        let face = canvas.disc((5.0 + nudge, top + 3.0), 3.0, 3.0);

        canvas.part(&face, GRAIN[1], LINE);
        canvas.fill(&canvas.disc((4.5 + nudge, top + 2.5), 1.8, 1.8), GRAIN[2]);
        canvas.fill(&canvas.block(4.5 + nudge, top + 2.5, 1.0, 1.0), GRAIN[0]);
    }

    tuft(&mut canvas, 17, 32);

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
