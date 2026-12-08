//! Samples the fields on a coarse grid and reads them back smoothly per pixel. The grid is aligned to the
//! world, so neighbouring chunks join without a seam.
//!
//! Samples are stored in single precision, as they were in the TypeScript: results depend on it.

use crate::{
    TILE,
    generator::{Fields, WorldGen},
    noise::Noise2D,
};

/// Pixels between exact samples.
const STEP: i64 = 4;
/// Extra samples around the area, for the interpolation and slopes.
const PADDING: i64 = 3;
/// Pixel rows readable above the top and below the bottom, for slopes.
const ROWS_ABOVE: i64 = 4;
/// Pixels readable beyond the left and right edges, for slopes.
const MARGIN: i64 = 2;

// The channels of the grid, in the order they are stored.
const ELEVATION: usize = 0;
const TEMPERATURE: usize = 1;
const MOISTURE: usize = 2;
const LAKE: usize = 3;
const RARE: usize = 4;
const GROVE: usize = 5;
const VARIATION: usize = 6;
const GRAIN: usize = 7;
const RIFT: usize = 8;
const CHANNELS: usize = 9;

/// Everything the colour of one pixel of ground depends on.
#[derive(Debug, Clone, Copy)]
pub(crate) struct SurfaceSample {
    pub(crate) fields: Fields,
    /// Rise towards the east and the south, for lighting.
    pub(crate) slope_x: f64,
    pub(crate) slope_y: f64,
    /// Gentle large scale variation, -1 to 1.
    pub(crate) variation: f64,
    /// Fine rock grain, -1 to 1.
    pub(crate) grain: f64,
    /// Thin wandering lines, 0 to 1 along their middles.
    pub(crate) crack: f64,
}

/// Catmull-Rom weights for an offset between samples, which keeps contours smooth.
// Written out as the formula is: `midpoint` may round differently from the TypeScript.
#[allow(clippy::manual_midpoint)]
fn weights(offset: i64) -> [f64; 4] {
    let t = offset as f64 / STEP as f64;
    let t2 = t * t;
    let t3 = t2 * t;

    [
        (-t3 + 2.0 * t2 - t) / 2.0,
        (3.0 * t3 - 5.0 * t2 + 2.0) / 2.0,
        (-3.0 * t3 + 4.0 * t2 + t) / 2.0,
        (t3 - t2) / 2.0,
    ]
}

pub(crate) struct FieldSampler {
    /// Every grid row, already interpolated across, so a pixel only blends four rows.
    stretched: [Vec<f32>; CHANNELS],
    stretched_width: usize,
    /// For each pixel row, where its four grid rows start and how much each counts.
    row_start: Vec<usize>,
    row_weights: Vec<[f32; 4]>,
}

impl FieldSampler {
    /// Samples an area of `width` by `height` pixels whose corner is at the origin given.
    pub(crate) fn new(world: &WorldGen, origin_x: i64, origin_y: i64, width: i64, height: i64) -> Self {
        let columns = (width as u64).div_ceil(STEP as u64) as i64 + PADDING * 2 + 1;
        let rows = (height as u64).div_ceil(STEP as u64) as i64 + PADDING * 2 + 1;
        let seed = world.seed();
        let variation = Noise2D::new(seed ^ 0xa00a);
        let grain = Noise2D::new(seed ^ 0xd00d);
        let rift = Noise2D::new(seed ^ 0xb00b);
        let mut grid: [Vec<f32>; CHANNELS] = std::array::from_fn(|_| vec![0.0; (columns * rows) as usize]);

        for row in 0..rows {
            for column in 0..columns {
                let x = (origin_x + (column - PADDING) * STEP) as f64 / TILE as f64;
                let y = (origin_y + (row - PADDING) * STEP) as f64 / TILE as f64;
                let index = (row * columns + column) as usize;
                let fields = world.fields(x, y);
                let crack =
                    1.0 - (rift.sample(x / 13.0, y / 13.0) * 0.8 + rift.sample(x / 4.0, y / 4.0) * 0.2).abs();
                let rough =
                    grain.sample(x / 2.8, y / 2.1) * 0.75 + grain.sample(x / 1.2 + 31.0, y / 1.2) * 0.25;

                grid[ELEVATION][index] = fields.elevation as f32;
                grid[TEMPERATURE][index] = fields.temperature as f32;
                grid[MOISTURE][index] = fields.moisture as f32;
                grid[LAKE][index] = fields.lake as f32;
                grid[RARE][index] = fields.rare as f32;
                grid[GROVE][index] = fields.grove as f32;
                grid[VARIATION][index] = variation.sample(x / 7.0, y / 7.0) as f32;
                grid[GRAIN][index] = rough as f32;
                grid[RIFT][index] = libm::pow(crack, 9.0) as f32;
            }
        }

        let stretched_width = (width + MARGIN * 2) as usize;
        let stretched = grid.map(|channel| {
            let mut stretched = vec![0.0_f32; rows as usize * stretched_width];

            for row in 0..rows {
                for index in 0..stretched_width {
                    let x = index as i64 - MARGIN;
                    let start = (row * columns + x.div_euclid(STEP) + PADDING - 1) as usize;
                    let weights = weights(x.rem_euclid(STEP));
                    let sum: f64 = (0..4).map(|i| f64::from(channel[start + i]) * weights[i]).sum();

                    stretched[row as usize * stretched_width + index] = sum as f32;
                }
            }

            stretched
        });

        let span = height + ROWS_ABOVE * 2;
        let row_start = (0..span)
            .map(|at| ((at - ROWS_ABOVE).div_euclid(STEP) + PADDING - 1) as usize * stretched_width)
            .collect();
        let row_weights = (0..span)
            .map(|at| weights((at - ROWS_ABOVE).rem_euclid(STEP)).map(|w| w as f32))
            .collect();

        Self {
            stretched,
            stretched_width,
            row_start,
            row_weights,
        }
    }

    /// One channel at a pixel offset from the origin.
    fn value(&self, channel: usize, x: i64, y: i64) -> f64 {
        let at = (y + ROWS_ABOVE) as usize;
        let data = &self.stretched[channel];
        let start = self.row_start[at] + (x + MARGIN) as usize;
        let weights = &self.row_weights[at];

        (0..4)
            .map(|i| f64::from(data[start + self.stretched_width * i]) * f64::from(weights[i]))
            .sum()
    }

    pub(crate) fn elevation(&self, x: i64, y: i64) -> f64 {
        self.value(ELEVATION, x, y)
    }

    /// How strongly a rift would open here, 0 to 255.
    pub(crate) fn rift(&self, x: i64, y: i64) -> f64 {
        (self.value(RIFT, x, y) * 255.0).clamp(0.0, 255.0)
    }

    pub(crate) fn read(&self, x: i64, y: i64) -> SurfaceSample {
        SurfaceSample {
            fields: Fields {
                elevation: self.value(ELEVATION, x, y),
                temperature: self.value(TEMPERATURE, x, y),
                moisture: self.value(MOISTURE, x, y),
                lake: self.value(LAKE, x, y),
                rare: self.value(RARE, x, y),
                grove: self.value(GROVE, x, y),
            },
            slope_x: self.elevation(x + 2, y) - self.elevation(x - 2, y),
            slope_y: self.elevation(x, y + 2) - self.elevation(x, y - 2),
            variation: self.value(VARIATION, x, y),
            grain: self.value(GRAIN, x, y),
            crack: self.value(RIFT, x, y),
        }
    }
}
