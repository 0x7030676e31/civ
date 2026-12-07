//! Lakes on a jittered grid. Some grid points in low, damp country hold one: a few overlapping round shapes
//! with a ragged shore. The land around is carved down to meet the water.

use std::cell::RefCell;
// Both maps are caches that are only ever looked up, so their order can never be seen.
#[allow(clippy::disallowed_types)]
use std::collections::HashMap;

use civ_core::{js, rng::hash01};

use crate::layers::Layers;

/// Distance between possible lakes, in tiles.
const SPACING: f64 = 34.0;

/// Distance beyond the water's edge over which a lake shapes the land, in tiles.
pub(crate) const SHORE_REACH: f64 = 6.0;

/// Lakes only form on land between these heights: above the beach and below the hills.
const LOWEST: f64 = 0.06;
const HIGHEST: f64 = 0.38;

#[derive(Debug, Clone, Copy)]
struct Circle {
    x: f64,
    y: f64,
    radius: f64,
}

#[derive(Debug, Clone, Copy)]
struct Lake {
    circles: [Circle; 3],
    level: f64,
}

/// What the lakes are doing at one spot.
#[derive(Debug, Clone, Copy)]
pub(crate) struct LakeSample {
    /// Tiles inside the water's edge; negative outside, down to `-SHORE_REACH`.
    pub(crate) inside: f64,
    /// Height of the water nearby.
    pub(crate) level: f64,
}

#[derive(Debug, Clone)]
#[allow(clippy::disallowed_types)]
pub(crate) struct Lakes {
    seed: u32,
    sites: RefCell<HashMap<(i64, i64), Option<Lake>>>,
    cells: RefCell<HashMap<(i64, i64), Vec<Lake>>>,
}

impl Lakes {
    pub(crate) fn new(seed: u32) -> Self {
        Self {
            seed,
            sites: RefCell::default(),
            cells: RefCell::default(),
        }
    }

    fn site(&self, layers: &Layers, column: i64, row: i64) -> Option<Lake> {
        *self
            .sites
            .borrow_mut()
            .entry((column, row))
            .or_insert_with(|| self.form(layers, column, row))
    }

    fn form(&self, layers: &Layers, column: i64, row: i64) -> Option<Lake> {
        let roll = |salt: u32| hash01(column, row, js::salted(self.seed, salt));
        let x = (column as f64 + 0.25 + roll(0x71) * 0.5) * SPACING;
        let y = (row as f64 + 0.25 + roll(0x72) * 0.5) * SPACING;
        let height = layers.base(x, y).elevation;

        // Damp country holds more lakes than dry country.
        if !(LOWEST..=HIGHEST).contains(&height) || roll(0x73) > layers.humidity(x, y) * 0.75 {
            return None;
        }

        let size = roll(0x74);
        let radius = 3.6 + size * size * 6.0;
        let beside = |extra: u32| {
            let angle = roll(0x75 + extra) * std::f64::consts::PI * 2.0;

            Circle {
                x: x + libm::cos(angle) * radius * 0.85,
                y: y + libm::sin(angle) * radius * 0.55,
                radius: radius * (0.45 + roll(0x77 + extra) * 0.35),
            }
        };

        Some(Lake {
            circles: [Circle { x, y, radius }, beside(0), beside(1)],
            level: height,
        })
    }

    pub(crate) fn sample(&self, layers: &Layers, x: f64, y: f64) -> LakeSample {
        let key = ((x / SPACING).floor() as i64, (y / SPACING).floor() as i64);

        if let Some(nearby) = self.cells.borrow().get(&key) {
            return blend(layers, nearby, x, y);
        }

        let mut nearby = Vec::new();

        for dy in -1..=1 {
            for dx in -1..=1 {
                nearby.extend(self.site(layers, key.0 + dx, key.1 + dy));
            }
        }

        let sample = blend(layers, &nearby, x, y);

        self.cells.borrow_mut().insert(key, nearby);

        sample
    }
}

fn blend(layers: &Layers, lakes: &[Lake], x: f64, y: f64) -> LakeSample {
    let mut inside = -SHORE_REACH;
    // Where the shores of two lakes come close, the height of the water is blended between them.
    let mut weights = 0.0;
    let mut levels = 0.0;

    for lake in lakes {
        let mut edge = f64::NEG_INFINITY;

        for circle in &lake.circles {
            let distance = libm::hypot(x - circle.x, (y - circle.y) * 1.2);
            let shape = circle.radius - distance;
            // The circles melt into one outline.
            let overlap = (2.0 - (shape - edge).abs()).max(0.0) / 2.0;

            edge = edge.max(shape) + overlap * overlap * 0.5;
        }

        edge +=
            layers.shore.sample(x / 8.0, y / 8.0) * 1.3 + layers.shore.sample(x / 3.2 + 40.0, y / 3.2) * 0.35;

        if edge > -SHORE_REACH {
            let weight = libm::exp(edge * 2.0);

            weights += weight;
            levels += lake.level * weight;
            inside = inside.max(edge);
        }
    }

    LakeSample {
        inside: inside.clamp(-SHORE_REACH, 12.0),
        level: if weights > 0.0 { levels / weights } else { 0.0 },
    }
}
