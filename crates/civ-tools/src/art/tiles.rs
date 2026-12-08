//! Things that lie on the ground by the tile: the stakes of a building site, and
//! the square that marks where something is being placed.

use super::canvas::{Canvas, LINE, Rgb};

const SIDE: i32 = 16;
/// A short post with a cord, for the corners of a building site.
pub(super) fn stake() -> Canvas {
    let mut canvas = Canvas::new(7, 12, 0, false);

    canvas.stamp(
        &["pww", "ppw", "rrr", "ppw", "ppw", "ppw", "ppw", "ppw"],
        (2, 2),
        &[
            ('p', [0x8d, 0x67, 0x53]),
            ('w', [0xb3, 0x8d, 0x66]),
            ('r', [0xb4, 0x3f, 0x47]),
        ],
        Some(LINE),
    );

    canvas
}

/// A square of one tile, to be tinted: where something is about to be put.
pub(super) fn marker() -> Canvas {
    let mut canvas = Canvas::new(SIDE, SIDE, 0, false);
    let all = canvas.block(0.0, 0.0, f64::from(SIDE), f64::from(SIDE));
    let inner = canvas.block(1.0, 1.0, f64::from(SIDE - 2), f64::from(SIDE - 2));

    canvas.wash(&all, [0xff, 0xff, 0xff], 160);
    canvas.wash(&inner, [0xff, 0xff, 0xff], 70);

    canvas
}

/// An even square, for washing a colour over the land.
pub(super) fn wash() -> Canvas {
    let mut canvas = Canvas::new(SIDE, SIDE, 0, false);
    let all = canvas.block(0.0, 0.0, f64::from(SIDE), f64::from(SIDE));

    canvas.wash(&all, [0xff, 0xff, 0xff], 255);

    canvas
}

/// A speck, for drawing rings.
pub(super) fn dot() -> Canvas {
    let mut canvas = Canvas::new(2, 2, 0, false);
    let all = canvas.block(0.0, 0.0, 2.0, 2.0);

    canvas.wash(&all, [0xff, 0xff, 0xff], 255);

    canvas
}

/// What somebody carries, held over their head: split logs, or lumps of stone.
pub(super) fn bundle(stone: bool) -> Canvas {
    let mut canvas = Canvas::new(14, 9, 0, false);

    if stone {
        canvas.stamp(
            &[
                "...hh.....",
                "..hllm....",
                ".hhlmmhh..",
                "hllmmhllm.",
                "lmmmmllmmm",
            ],
            (2, 2),
            &[
                ('h', [0xc1, 0xbb, 0xb6]),
                ('l', [0x98, 0x97, 0x9a]),
                ('m', [0x71, 0x67, 0x7c]),
            ],
            Some(LINE),
        );
    } else {
        canvas.stamp(
            &[
                "wpbbbbbbb.",
                "ppmmmmmmm.",
                ".wpbbbbbbb",
                ".ppmmmmmmm",
                "wpbbbbbbb.",
                "ppmmmmmmm.",
            ],
            (2, 2),
            &[
                ('w', [0xf8, 0xe4, 0xc5]),
                ('p', [0xbb, 0x95, 0x7c]),
                ('b', [0x8d, 0x67, 0x53]),
                ('m', [0x6b, 0x4a, 0x4a]),
            ],
            Some(LINE),
        );
    }

    canvas
}

/// A basket of food held over somebody's head, heaped with what its two colours say.
pub(super) fn basket(heap: Rgb, shine: Rgb) -> Canvas {
    let mut canvas = Canvas::new(14, 9, 0, false);

    canvas.stamp(
        &[
            "..hshshs..",
            ".hhhshhhh.",
            "wwwwwwwwww",
            ".bwbwbwbw.",
            "..bbbbbb..",
        ],
        (2, 2),
        &[
            ('h', heap),
            ('s', shine),
            ('w', [0xc2, 0x9a, 0x6e]),
            ('b', [0x8d, 0x67, 0x53]),
        ],
        Some(LINE),
    );

    canvas
}
