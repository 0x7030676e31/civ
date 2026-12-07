//! The noise layers of a world, and the two things worked out from them that lakes need to know first.

use civ_core::math::{clamp01, lerp, smoothstep};

use crate::noise::Noise2D;

/// The lowest that a lake carves the land.
pub(crate) const INLAND_FLOOR: f64 = 0.068;

#[derive(Debug, Clone)]
pub(crate) struct Layers {
    pub(crate) continent: Noise2D,
    pub(crate) detail: Noise2D,
    pub(crate) range: Noise2D,
    pub(crate) peaks: Noise2D,
    pub(crate) saddle: Noise2D,
    pub(crate) temperature: Noise2D,
    pub(crate) moisture: Noise2D,
    pub(crate) rare: Noise2D,
    pub(crate) grove: Noise2D,
    /// Shapes the shores of lakes.
    pub(crate) shore: Noise2D,
}

/// The land before mountains and lakes.
pub(crate) struct Base {
    pub(crate) continent: f64,
    pub(crate) elevation: f64,
}

impl Layers {
    pub(crate) fn new(seed: u32) -> Self {
        let stream = |salt: u32| Noise2D::new(seed ^ salt);

        Self {
            continent: stream(0x1001),
            detail: stream(0x2002),
            range: stream(0x3003),
            peaks: stream(0x3333),
            saddle: stream(0xe00e),
            temperature: stream(0x4004),
            moisture: stream(0x5005),
            rare: stream(0x9009),
            grove: stream(0xc00c),
            shore: stream(0x8008),
        }
    }

    pub(crate) fn base(&self, x: f64, y: f64) -> Base {
        let continent = self.continent.fbm(x / 260.0, y / 260.0, 4, 0.5);
        let detail = self.detail.fbm(x / 60.0, y / 60.0, 3, 0.45);
        let rough = continent * 0.75 + detail * 0.2 + 0.1;
        // Well inland, hollows level off above beach height, so that no stray puddles or sand appear.
        let inland = smoothstep(-0.12, 0.03, continent);
        // A maximum with a rounded join: a sharp one would show as a lit crease.
        let levelled = (rough + INLAND_FLOOR + libm::hypot(rough - INLAND_FLOOR, 0.02)) / 2.0;

        Base {
            continent,
            elevation: lerp(rough, levelled, inland),
        }
    }

    /// From 0 (arid) to 1 (drenched).
    pub(crate) fn humidity(&self, x: f64, y: f64) -> f64 {
        clamp01(0.5 + self.moisture.fbm(x / 170.0, y / 170.0, 3, 0.5) * 0.8)
    }
}
