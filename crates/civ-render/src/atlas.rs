//! Packing many small pictures into one, so that thousands of things can be drawn in one call.

use crate::picture::Image;

/// Width of the atlas. Its height is whatever the pictures need.
pub(crate) const ATLAS_WIDTH: u32 = 2048;

/// Lays pictures out in shelves, the tallest first. Returns the atlas and where each picture went, in the
/// order they were given.
pub(crate) fn pack(images: &[Image]) -> (Image, Vec<(u32, u32)>) {
    let mut order: Vec<usize> = (0..images.len()).collect();

    order.sort_by_key(|&index| std::cmp::Reverse(images[index].height));

    let mut places = vec![(0, 0); images.len()];
    let (mut x, mut y, mut shelf) = (0, 0, 0);

    for &index in &order {
        let image = &images[index];

        assert!(image.width <= ATLAS_WIDTH, "a sprite wider than the atlas");

        if x + image.width > ATLAS_WIDTH {
            x = 0;
            y += shelf;
            shelf = 0;
        }

        places[index] = (x, y);
        x += image.width;
        shelf = shelf.max(image.height);
    }

    let height = (y + shelf).max(1);
    let mut atlas = Image {
        width: ATLAS_WIDTH,
        height,
        rgba: vec![0; (ATLAS_WIDTH * height) as usize * 4],
    };

    for (image, &(left, top)) in images.iter().zip(&places) {
        for row in 0..image.height {
            let from = (row * image.width) as usize * 4;
            let to = ((top + row) * ATLAS_WIDTH + left) as usize * 4;
            let length = image.width as usize * 4;

            atlas.rgba[to..to + length].copy_from_slice(&image.rgba[from..from + length]);
        }
    }

    (atlas, places)
}
