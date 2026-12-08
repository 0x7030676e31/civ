//! A tongue of fire, laid over a burning building as many times as the blaze is strong.

use super::{
    canvas::{Canvas, LINE},
    parts::{BLAZE, FIRE},
};

pub(super) fn paint() -> Vec<Canvas> {
    BLAZE
        .iter()
        .map(|rows| {
            let mut canvas = Canvas::new(16, 16, 0, false);

            canvas.stamp(rows, (2, 2), &FIRE, Some(LINE));

            canvas
        })
        .collect()
}
