//! Rectangles of pixels: unpacking the PNG files built into the program and cutting pictures out of them.

/// A rectangle of pixels, four bytes each.
#[derive(Debug, Clone)]
pub struct Image {
    pub width: u32,
    pub height: u32,
    pub rgba: Vec<u8>,
}

/// Unpacks a PNG file built into the program.
pub fn decode(png: &[u8]) -> Image {
    let mut reader = png::Decoder::new(std::io::Cursor::new(png))
        .read_info()
        .expect("a picture built into the program is a PNG");
    let size = reader.output_buffer_size().expect("a picture sheet is small");
    let mut rgba = vec![0; size];
    let info = reader
        .next_frame(&mut rgba)
        .expect("a picture built into the program is whole");

    assert_eq!(
        info.color_type,
        png::ColorType::Rgba,
        "pictures carry transparency"
    );

    Image {
        width: info.width,
        height: info.height,
        rgba,
    }
}

impl Image {
    /// A sheet of equal cells in one row, cut apart and each trimmed to what shows of it.
    pub fn cells(&self, cell_width: u32) -> Vec<Image> {
        (0..self.width / cell_width)
            .map(|cell| {
                self.part((cell * cell_width, 0), (cell_width, self.height))
                    .trimmed()
                    .1
            })
            .collect()
    }

    /// The part of the picture that starts at a corner, copied out.
    #[must_use]
    pub fn part(&self, (left, top): (u32, u32), (width, height): (u32, u32)) -> Image {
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
    pub fn trimmed(&self) -> ((u32, u32), Image) {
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
