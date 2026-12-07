//! Seeded 2D simplex noise, and the two ways of layering it.

use civ_core::rng::Rng;

const SQRT_3: f64 = 1.7320508075688772;
const SKEW: f64 = 0.5 * (SQRT_3 - 1.0);
const UNSKEW: f64 = (3.0 - SQRT_3) / 6.0;
const GRADIENTS: [(f64, f64); 8] = [
    (1.0, 1.0),
    (-1.0, 1.0),
    (1.0, -1.0),
    (-1.0, -1.0),
    (1.0, 0.0),
    (-1.0, 0.0),
    (0.0, 1.0),
    (0.0, -1.0),
];

/// Noise returning roughly -1 to 1.
#[derive(Clone)]
pub struct Noise2D {
    permutation: [u8; 512],
}

impl std::fmt::Debug for Noise2D {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("Noise2D")
    }
}

impl Noise2D {
    pub fn new(seed: u32) -> Self {
        let mut rng = Rng::new(seed);
        let mut shuffled: [u8; 256] = std::array::from_fn(|index| index as u8);

        for i in (1..256).rev() {
            let j = (rng.next_f64() * (i + 1) as f64).floor() as usize;

            shuffled.swap(i, j);
        }

        Self {
            permutation: std::array::from_fn(|index| shuffled[index & 255]),
        }
    }

    /// What one corner of a simplex adds at an offset from it.
    fn corner(&self, grid_x: usize, grid_y: usize, x: f64, y: f64) -> f64 {
        let mut falloff = 0.5 - x * x - y * y;

        if falloff <= 0.0 {
            return 0.0;
        }

        let index = grid_x + usize::from(self.permutation[grid_y]);
        let (gradient_x, gradient_y) = GRADIENTS[usize::from(self.permutation[index] & 7)];

        falloff *= falloff;

        falloff * falloff * (gradient_x * x + gradient_y * y)
    }

    pub fn sample(&self, input_x: f64, input_y: f64) -> f64 {
        let skew = (input_x + input_y) * SKEW;
        let cell_x = (input_x + skew).floor();
        let cell_y = (input_y + skew).floor();
        let unskew = (cell_x + cell_y) * UNSKEW;
        let x = input_x - (cell_x - unskew);
        let y = input_y - (cell_y - unskew);
        let step_x = usize::from(x > y);
        let step_y = 1 - step_x;
        let grid_x = (cell_x as i64 & 255) as usize;
        let grid_y = (cell_y as i64 & 255) as usize;

        let total = self.corner(grid_x, grid_y, x, y)
            + self.corner(
                grid_x + step_x,
                grid_y + step_y,
                x - step_x as f64 + UNSKEW,
                y - step_y as f64 + UNSKEW,
            )
            + self.corner(
                grid_x + 1,
                grid_y + 1,
                x - 1.0 + 2.0 * UNSKEW,
                y - 1.0 + 2.0 * UNSKEW,
            );

        70.0 * total
    }

    /// Fractal Brownian motion: several octaves, brought back to about -1 to 1.
    pub fn fbm(&self, x: f64, y: f64, octaves: u32, gain: f64) -> f64 {
        let mut amplitude = 1.0;
        let mut frequency = 1.0;
        let mut sum = 0.0;
        let mut norm = 0.0;

        for _ in 0..octaves {
            sum += amplitude * self.sample(x * frequency, y * frequency);
            norm += amplitude;
            amplitude *= gain;
            frequency *= 2.0;
        }

        sum / norm
    }

    /// Ridged noise from 0 to 1, with sharp crests where the noise crosses zero.
    pub fn ridged(&self, x: f64, y: f64, octaves: u32) -> f64 {
        let mut amplitude = 0.5;
        let mut frequency = 1.0;
        let mut sum = 0.0;
        let mut norm = 0.0;

        for _ in 0..octaves {
            let crest = 1.0 - self.sample(x * frequency, y * frequency).abs();

            sum += amplitude * crest * crest;
            norm += amplitude;
            amplitude *= 0.5;
            frequency *= 2.0;
        }

        sum / norm
    }
}
