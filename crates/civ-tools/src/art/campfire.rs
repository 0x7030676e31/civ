//! The camp's hearth: a ring of stones, a fire, and a pot on a tripod. It looks the same from every side.

use super::{
    canvas::{Canvas, LINE, Rgb},
    parts::{BLAZE, FIRE, FLAMES, lashing, pole, tuft},
};

const MIDDLE: f64 = 26.0;
const FRAMES: usize = 4;

const STONES: [(char, Rgb); 4] = [
    ('d', [0x4d, 0x37, 0x51]),
    ('m', [0x71, 0x67, 0x7c]),
    ('l', [0x87, 0x83, 0x8f]),
    ('h', [0xa8, 0x9d, 0xa1]),
];
const BIG: [&str; 7] = [
    "..hhll..", ".hhlllm.", "hhllllmm", "hlllllmm", "llllmmmd", ".mmmmmd.", "..dddd..",
];
const SMALL: [&str; 5] = [".hhl.", "hhllm", "hllmm", "lmmmd", ".ddd."];

const POT: [(char, Rgb); 5] = [
    ('d', [0x34, 0x1d, 0x34]),
    ('m', [0x48, 0x38, 0x4b]),
    ('h', [0x6a, 0x5a, 0x70]),
    ('e', [0xbf, 0x7b, 0x52]),
    ('y', [0xfb, 0xc9, 0x55]),
];
const KETTLE: [&str; 11] = [
    "hhhhhhhhhhhhhh",
    "hddeeeeeeeeddm",
    ".dddddddddddd.",
    "hhmmmmmmmmmmdd",
    "hhmmmmmmmmmmdd",
    "hmmmmmmmmmmmdd",
    "hmmmmmmmmmmmdd",
    ".mmmmmmmmmmdd.",
    ".dmmmmmmmmddd.",
    "..dddddddddd..",
    "...dddddddd...",
];

/// Sparks that rise over the frames: from the fire's middle, across and up.
const SPARKS: [[(i32, i32); 2]; FRAMES] = [
    [(-7, 2), (6, 8)],
    [(-8, 6), (7, 12)],
    [(-6, 11), (8, 2)],
    [(5, 5), (-9, 14)],
];

fn stone(canvas: &mut Canvas, big: bool, x: i32, y: i32) {
    if big {
        canvas.stamp(&BIG, (x, y), &STONES, Some(LINE));
    } else {
        canvas.stamp(&SMALL, (x, y), &STONES, Some(LINE));
    }
}

/// The ring seen from above and before: its middle row, and how far it reaches across and down the picture.
const RING: f64 = 43.0;
const ACROSS: f64 = 21.0;
const DEEP: f64 = 13.0;
/// Stones about the ring.
const AROUND: usize = 18;

/// The stones of one half of the ring, farthest first so that nearer ones lie over them.
fn half_ring(canvas: &mut Canvas, near: bool) {
    let mut stones: Vec<(f64, f64)> = (0..AROUND)
        .map(|at| {
            let turn = (at as f64 + 0.5) / AROUND as f64 * std::f64::consts::TAU;

            (turn.cos(), turn.sin())
        })
        .filter(|&(_, down)| (down > 0.0) == near)
        .collect();

    stones.sort_by(|a, b| a.1.total_cmp(&b.1));

    for (across, down) in stones {
        // Those at the back look smaller.
        let big = down > -0.35;
        let (wide, tall) = if big { (8.0, 7.0) } else { (5.0, 5.0) };
        let x = MIDDLE + across * ACROSS - wide / 2.0;
        let y = RING + down * DEEP - tall / 2.0;

        stone(canvas, big, x.round() as i32, y.round() as i32);
    }
}

fn frame_of(frame: usize) -> Canvas {
    let mut canvas = Canvas::new(52, 61, 0, false);
    let cast = canvas.disc((MIDDLE + 1.0, RING + 1.0), ACROSS + 4.0, DEEP + 3.0);

    canvas.shadow(&cast);

    // The dark bed inside the ring, and the ring's far side.
    let bed = canvas.disc((MIDDLE, RING), ACROSS - 2.0, DEEP - 1.0);

    canvas.part(&bed, [0x44, 0x1f, 0x35], LINE);
    half_ring(&mut canvas, false);

    // The pole of the tripod that stands behind the pot.
    pole(&mut canvas, (MIDDLE, 7.0), (MIDDLE + 3.0, 35.0), 2.6, false);

    // Charred logs, and three tongues of flame out of step with each other.
    pole(&mut canvas, (15.0, 41.0), (36.0, 48.0), 3.0, false);
    pole(&mut canvas, (37.0, 41.0), (16.0, 48.0), 3.0, false);

    let glow = canvas.disc((MIDDLE, 43.0), 9.0, 4.0);

    canvas.fill(&glow, [0xbf, 0x4f, 0x35]);

    for (x, y, lag) in [(15, 40, 1), (32, 40, 3)] {
        canvas.stamp(&FLAMES[(frame + lag) % FRAMES], (x, y), &FIRE, None);
    }

    canvas.stamp(&BLAZE[frame], (20, 36), &FIRE, None);

    for (across, up) in SPARKS[frame] {
        canvas.dot(MIDDLE as i32 + across, 40 - up, FIRE[2].1);
    }

    // The pot on its chain, over the flames.
    let chain = canvas.block(MIDDLE - 0.5, 11.0, 1.0, 13.0);

    canvas.part(&chain, [0x87, 0x83, 0x8f], LINE);
    canvas.stamp(&KETTLE, (19, 24), &POT, Some(LINE));
    canvas.dot(23 + 3 * (frame as i32 % 3), 25, POT[4].1);

    pole(&mut canvas, (MIDDLE - 1.0, 7.0), (11.0, 49.0), 2.8, false);
    pole(&mut canvas, (MIDDLE + 1.0, 7.0), (41.0, 49.0), 2.8, false);
    pole(&mut canvas, (MIDDLE - 4.0, 3.0), (MIDDLE + 1.0, 11.0), 2.8, true);
    pole(&mut canvas, (MIDDLE + 4.0, 3.0), (MIDDLE - 1.0, 11.0), 2.8, true);
    lashing(&mut canvas, MIDDLE - 3.0, 9.0, 6.0);

    half_ring(&mut canvas, true);

    // The fire lights the faces of the near stones.
    let warm = [0xbc, 0x72, 0x4f];

    for (x, y) in [(20, 54), (22, 54), (29, 54), (31, 54), (13, 51), (38, 51)] {
        if (x + frame as i32) % 3 != 0 {
            canvas.dot(x, y, warm);
        }
    }

    tuft(&mut canvas, 2, 52);
    tuft(&mut canvas, 44, 52);

    canvas
}

pub(super) fn paint() -> Vec<Canvas> {
    (0..FRAMES).map(|frame| frame_of(frame).framed()).collect()
}
