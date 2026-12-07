//! Sea and lakes are one body of water: the union of their shapes, so no shore is drawn where they meet.

use civ_core::math::{clamp01, smoothstep};

use crate::generator::Fields;

/// How strongly neighbouring shores melt into each other.
const MELT: f64 = 1.5;
/// Width of the foam along a lake, in tiles.
const LAKE_FOAM: f64 = 0.32;

#[derive(Debug, Clone, Copy)]
pub struct Water {
    /// Distance inside the shore: 0 at the waterline, 1 where the foam ends.
    pub shore: f64,
    /// 0 (wading) to 1 (abyss).
    pub depth: f64,
}

/// A maximum with a rounded crease, so that joining waters get one smooth outline.
fn meet(a: f64, b: f64) -> f64 {
    let overlap = (MELT - (a - b).abs()).max(0.0) / MELT;

    a.max(b) + overlap * overlap * MELT * 0.25
}

/// The water at a spot, or none on dry land.
pub fn water_at(fields: &Fields) -> Option<Water> {
    let sea = (-fields.elevation / 0.008).max(-10.0);
    let inland = (fields.lake / LAKE_FOAM).max(-10.0);
    let shore = meet(sea, inland);

    if shore <= 0.0 {
        return None;
    }

    let salt = if sea > 0.0 {
        clamp01(-fields.elevation / 0.4)
    } else {
        0.0
    };
    let fresh = if inland > 0.0 {
        smoothstep(0.2, 4.5, fields.lake) * 0.55 * smoothstep(-0.015, 0.0, fields.elevation)
    } else {
        0.0
    };

    Some(Water {
        shore,
        depth: salt.max(fresh).max(0.0),
    })
}
