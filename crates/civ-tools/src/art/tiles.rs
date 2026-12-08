//! Things that lie on the ground by the tile: trodden paths and floors, the stakes of a building site, and
//! the square that marks where something is being placed.

use super::canvas::{Canvas, LINE, Rgb};

const SIDE: i32 = 16;
/// Trodden earth: the middle, the darker grit in it and the pale.
const EARTH: [Rgb; 3] = [[0xb4, 0x85, 0x58], [0xc8, 0x97, 0x62], [0xd8, 0xab, 0x72]];
/// The packed earth under a building, quieter than a path.
const FLOOR: [Rgb; 3] = [[0x93, 0x70, 0x52], [0xa5, 0x7f, 0x5c], [0xb5, 0x8f, 0x69]];

/// How far each pixel along a ragged edge is pulled in.
const FRAY: [i32; 16] = [1, 1, 1, 2, 2, 2, 1, 1, 1, 1, 2, 2, 1, 1, 1, 1];

/// One tile of path or floor. The bits of `joined` say which neighbours are paved too: 1 north, 2 east,
/// 4 south, 8 west. The edge is frayed where there is no neighbour.
fn paving(joined: u8, floor: bool) -> Canvas {
    let colours = if floor { FLOOR } else { EARTH };
    let mut canvas = Canvas::new(SIDE, SIDE, 0, false);
    let open = |bit: u8| joined & bit == 0;
    let mut mask = canvas.nothing();

    for y in 0..SIDE {
        for x in 0..SIDE {
            let north = if open(1) { FRAY[x as usize] } else { 0 };
            let south = if open(4) {
                FRAY[((x + 5) % SIDE) as usize]
            } else {
                0
            };
            let west = if open(8) {
                FRAY[((y + 9) % SIDE) as usize]
            } else {
                0
            };
            let east = if open(2) {
                FRAY[((y + 2) % SIDE) as usize]
            } else {
                0
            };
            // Two open edges meet in a rounded corner.
            let rounded = [
                (open(1) && open(8), x, y),
                (open(1) && open(2), SIDE - 1 - x, y),
                (open(4) && open(8), x, SIDE - 1 - y),
                (open(4) && open(2), SIDE - 1 - x, SIDE - 1 - y),
            ]
            .iter()
            .any(|&(corner, across, down)| corner && across + down < 6);

            if x >= west && x < SIDE - east && y >= north && y < SIDE - south && !rounded {
                mask.add(x, y);
            }
        }
    }

    canvas.fill(&mask, colours[1]);

    for (x, y) in mask.pixels() {
        let grit = (x * 7 + y * 13 + x * y) % 23;

        if grit == 0 {
            canvas.dot(x, y, colours[0]);
        } else if grit == 11 {
            canvas.dot(x, y, colours[2]);
        }
    }

    // A softer rim, so that the earth fades into the grass.
    let inner = mask
        .and(&mask.shifted(1, 0))
        .and(&mask.shifted(-1, 0))
        .and(&mask.shifted(0, 1))
        .and(&mask.shifted(0, -1));
    let rim = mask.filter(|x, y| {
        let at_side = (x == 0 && !open(8))
            || (x == SIDE - 1 && !open(2))
            || (y == 0 && !open(1))
            || (y == SIDE - 1 && !open(4));

        !inner.has(x, y) && !at_side
    });

    canvas.wash(&rim, colours[0], 190);

    canvas
}

/// The earth that joins two path tiles meeting only at their corners: a round patch laid over the corner.
fn link() -> Canvas {
    let mut canvas = Canvas::new(SIDE, SIDE, 0, false);
    let patch = canvas.disc((8.0, 8.0), 6.0, 6.0);
    let middle = canvas.disc((8.0, 8.0), 4.8, 4.8);

    canvas.wash(&patch, EARTH[0], 190);
    canvas.fill(&middle, EARTH[1]);

    canvas
}

/// All sixteen ways a tile can join its neighbours, paths in the first row and floors in the second.
pub(super) fn paths() -> Vec<Vec<Canvas>> {
    let row = |floor| (0..16).map(|joined| paving(joined, floor)).collect::<Vec<_>>();
    let mut roads = row(false);

    roads.push(link());

    vec![roads, row(true)]
}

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
