//! Packing many small pictures into one, so that thousands of things can be drawn in one call.

/// A rectangle of pixels, four bytes each.
#[derive(Debug, Clone)]
pub(crate) struct Image {
    pub(crate) width: u32,
    pub(crate) height: u32,
    pub(crate) rgba: Vec<u8>,
}

/// Width of the atlas. Its height is whatever the pictures need.
pub(crate) const ATLAS_WIDTH: u32 = 1024;

impl Image {
    /// The part of the picture that starts at a corner, copied out.
    pub(crate) fn part(&self, (left, top): (u32, u32), (width, height): (u32, u32)) -> Image {
        let rgba = (top..top + height)
            .flat_map(|row| {
                let start = (row * self.width + left) as usize * 4;

                &self.rgba[start..start + width as usize * 4]
            })
            .copied()
            .collect();

        Image { width, height, rgba }
    }

    /// The smallest part holding every pixel that shows, and where it starts. Nothing at all if none does.
    pub(crate) fn trimmed(&self) -> ((u32, u32), Image) {
        let shown = |x: u32, y: u32| self.rgba[(y * self.width + x) as usize * 4 + 3] > 0;
        let columns: Vec<u32> = (0..self.width)
            .filter(|&x| (0..self.height).any(|y| shown(x, y)))
            .collect();
        let rows: Vec<u32> = (0..self.height)
            .filter(|&y| (0..self.width).any(|x| shown(x, y)))
            .collect();
        let (Some(&left), Some(&right), Some(&top), Some(&bottom)) =
            (columns.first(), columns.last(), rows.first(), rows.last())
        else {
            return ((0, 0), self.part((0, 0), (0, 0)));
        };

        (
            (left, top),
            self.part((left, top), (right - left + 1, bottom - top + 1)),
        )
    }
}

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
