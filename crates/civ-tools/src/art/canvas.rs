//! What the painters draw on: shapes as masks of pixels, filled with flat colours.

/// An opaque colour.
pub(super) type Rgb = [u8; 3];

/// The outline round every part.
pub(super) const LINE: Rgb = [0x33, 0x19, 0x2f];

/// A set of pixels of a canvas.
#[derive(Debug, Clone)]
pub(super) struct Mask {
    width: i32,
    height: i32,
    set: Vec<bool>,
}

impl Mask {
    fn from_fn(width: i32, height: i32, inside: impl Fn(i32, i32) -> bool) -> Self {
        let set = (0..height)
            .flat_map(|y| (0..width).map(move |x| (x, y)))
            .map(|(x, y)| inside(x, y))
            .collect();

        Self { width, height, set }
    }

    /// Whether a pixel is in the set. Pixels off the canvas never are.
    pub(super) fn has(&self, x: i32, y: i32) -> bool {
        (0..self.width).contains(&x)
            && (0..self.height).contains(&y)
            && self.set[(y * self.width + x) as usize]
    }

    /// The pixels of this set that also pass a test.
    pub(super) fn filter(&self, keep: impl Fn(i32, i32) -> bool) -> Self {
        Self::from_fn(self.width, self.height, |x, y| self.has(x, y) && keep(x, y))
    }

    pub(super) fn and(&self, other: &Self) -> Self {
        self.filter(|x, y| other.has(x, y))
    }

    pub(super) fn without(&self, other: &Self) -> Self {
        self.filter(|x, y| !other.has(x, y))
    }

    pub(super) fn or(&self, other: &Self) -> Self {
        Self::from_fn(self.width, self.height, |x, y| self.has(x, y) || other.has(x, y))
    }

    /// The set moved by whole pixels. What leaves the canvas is gone.
    pub(super) fn shifted(&self, dx: i32, dy: i32) -> Self {
        Self::from_fn(self.width, self.height, |x, y| self.has(x - dx, y - dy))
    }

    /// The set widened by one pixel up, down, left and right.
    fn grown(&self) -> Self {
        Self::from_fn(self.width, self.height, |x, y| {
            [(0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)]
                .iter()
                .any(|&(dx, dy)| self.has(x + dx, y + dy))
        })
    }

    /// Every pixel in the set, row by row.
    pub(super) fn pixels(&self) -> impl Iterator<Item = (i32, i32)> + '_ {
        (0..self.height)
            .flat_map(|y| (0..self.width).map(move |x| (x, y)))
            .filter(|&(x, y)| self.has(x, y))
    }

    pub(super) fn add(&mut self, x: i32, y: i32) {
        if (0..self.width).contains(&x) && (0..self.height).contains(&y) {
            self.set[(y * self.width + x) as usize] = true;
        }
    }
}

/// One frame being painted. Shapes are given in *layout* positions, which are moved in by the margin and, on
/// a mirrored canvas, turned left to right. Light is always painted from the upper left of the picture, so a
/// mirrored layout stays lit the same way.
#[derive(Debug, Clone)]
pub(super) struct Canvas {
    pub(super) width: i32,
    pub(super) height: i32,
    margin: i32,
    pub(super) mirrored: bool,
    /// Four bytes a pixel, row by row.
    pub(super) rgba: Vec<u8>,
}

impl Canvas {
    /// A clear canvas for a layout of `width`, with `margin` spare columns on both sides.
    pub(super) fn new(width: i32, height: i32, margin: i32, mirrored: bool) -> Self {
        let width = width + 2 * margin;

        Self {
            width,
            height,
            margin,
            mirrored,
            rgba: vec![0; (width * height) as usize * 4],
        }
    }

    /// The finished picture with one clear column added on each side and one clear row above, so that no
    /// outline lies on its edge.
    pub(super) fn framed(&self) -> Self {
        let width = self.width + 2;
        let height = self.height + 1;
        let row_bytes = self.width as usize * 4;
        let mut rgba = vec![0; (width * height) as usize * 4];

        for (row, pixels) in self.rgba.chunks(row_bytes).enumerate() {
            let start = ((row + 1) * width as usize + 1) * 4;

            rgba[start..start + row_bytes].copy_from_slice(pixels);
        }

        Self {
            width,
            height,
            margin: self.margin + 1,
            mirrored: self.mirrored,
            rgba,
        }
    }

    /// Layout x to canvas x.
    pub(super) fn x(&self, x: f64) -> f64 {
        let moved = x + f64::from(self.margin);

        if self.mirrored {
            f64::from(self.width) - moved
        } else {
            moved
        }
    }

    /// The pixels whose middles lie inside a polygon.
    pub(super) fn polygon(&self, corners: &[(f64, f64)]) -> Mask {
        let corners: Vec<(f64, f64)> = corners.iter().map(|&(x, y)| (self.x(x), y)).collect();

        Mask::from_fn(self.width, self.height, |x, y| {
            let (px, py) = (f64::from(x) + 0.5, f64::from(y) + 0.5);
            let ends = corners.iter().cycle().skip(1);
            let crossings = corners
                .iter()
                .zip(ends)
                .filter(|((_, y0), (_, y1))| (*y0 > py) != (*y1 > py))
                .filter(|((x0, y0), (x1, y1))| px < (x1 - x0) * (py - y0) / (y1 - y0) + x0)
                .count();

            crossings % 2 == 1
        })
    }

    /// An oval of the layout.
    pub(super) fn disc(&self, (x, y): (f64, f64), half_width: f64, half_height: f64) -> Mask {
        let middle = self.x(x);

        Mask::from_fn(self.width, self.height, |column, row| {
            let across = (f64::from(column) + 0.5 - middle) / half_width;
            let down = (f64::from(row) + 0.5 - y) / half_height;

            across * across + down * down <= 1.0
        })
    }

    /// A rectangle of the layout.
    pub(super) fn block(&self, x: f64, y: f64, width: f64, height: f64) -> Mask {
        self.polygon(&[(x, y), (x + width, y), (x + width, y + height), (x, y + height)])
    }

    /// A straight stick from one point to another.
    pub(super) fn bar(&self, from: (f64, f64), to: (f64, f64), width: f64) -> Mask {
        let (run, rise) = (to.0 - from.0, to.1 - from.1);
        let length = run.hypot(rise).max(f64::MIN_POSITIVE);
        let (across_x, across_y) = (-rise / length * width / 2.0, run / length * width / 2.0);

        self.polygon(&[
            (from.0 + across_x, from.1 + across_y),
            (to.0 + across_x, to.1 + across_y),
            (to.0 - across_x, to.1 - across_y),
            (from.0 - across_x, from.1 - across_y),
        ])
    }

    /// An empty set, to be added to.
    pub(super) fn nothing(&self) -> Mask {
        Mask::from_fn(self.width, self.height, |_, _| false)
    }

    /// The colour and cover of a canvas pixel.
    pub(super) fn at(&self, x: i32, y: i32) -> [u8; 4] {
        let start = (y * self.width + x) as usize * 4;
        let mut pixel = [0; 4];

        pixel.copy_from_slice(&self.rgba[start..start + 4]);

        pixel
    }

    /// Sets a canvas pixel. Outside the canvas nothing happens.
    fn set(&mut self, x: i32, y: i32, colour: Rgb, cover: u8) {
        if (0..self.width).contains(&x) && (0..self.height).contains(&y) {
            let start = (y * self.width + x) as usize * 4;

            self.rgba[start..start + 3].copy_from_slice(&colour);
            self.rgba[start + 3] = cover;
        }
    }

    pub(super) fn dot(&mut self, x: i32, y: i32, colour: Rgb) {
        self.set(x, y, colour, u8::MAX);
    }

    pub(super) fn fill(&mut self, mask: &Mask, colour: Rgb) {
        for (x, y) in mask.pixels() {
            self.set(x, y, colour, u8::MAX);
        }
    }

    /// Fills with a colour that lets the ground through.
    pub(super) fn wash(&mut self, mask: &Mask, colour: Rgb, cover: u8) {
        for (x, y) in mask.pixels() {
            self.set(x, y, colour, cover);
        }
    }

    /// A soft shadow wherever the shape falls on nothing.
    pub(super) fn shadow(&mut self, mask: &Mask) {
        let free = mask.filter(|x, y| self.at(x, y)[3] == 0);

        self.wash(&free, LINE, 70);
    }

    /// Draws a line one pixel wide round a shape.
    fn outline(&mut self, mask: &Mask, colour: Rgb) {
        self.fill(&mask.grown().without(mask), colour);
    }

    /// A shape standing in front of what is there: its outline, then its colour.
    pub(super) fn part(&mut self, mask: &Mask, colour: Rgb, outline: Rgb) {
        self.outline(mask, outline);
        self.fill(mask, colour);
    }

    /// A hand drawn picture with its top left corner at a layout position. `.` is clear.
    pub(super) fn stamp(
        &mut self,
        rows: &[&str],
        (x, y): (i32, i32),
        colours: &[(char, Rgb)],
        outline: Option<Rgb>,
    ) {
        let width = rows.first().map_or(0, |row| row.len() as i32);
        let left = if self.mirrored {
            self.width - (x + self.margin) - width
        } else {
            x + self.margin
        };
        let mut mask = self.nothing();
        let mut painted = Vec::new();

        for (down, row) in rows.iter().enumerate() {
            let mut letters: Vec<char> = row.chars().collect();

            if self.mirrored {
                letters.reverse();
            }

            for (across, letter) in letters.into_iter().enumerate() {
                if let Some(&(_, colour)) = colours.iter().find(|(key, _)| *key == letter) {
                    let at = (left + across as i32, y + down as i32);

                    mask.add(at.0, at.1);
                    painted.push((at, colour));
                }
            }
        }

        if let Some(line) = outline {
            self.outline(&mask, line);
        }

        for ((x, y), colour) in painted {
            self.dot(x, y, colour);
        }
    }
}
