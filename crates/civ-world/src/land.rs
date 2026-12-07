//! What the shape of the land allows, and how far up the screen it pushes what stands on it.

use civ_core::js;

use crate::generator::{HILL_LEVEL, MOUNTAIN_LEVEL, WorldGen};

/// Above this the ground is bare rock: nothing grows there.
pub const ROCK_LINE: f64 = 0.56;
/// Below this the ground is level: buildings can stand on it.
pub const LEVEL_GROUND: f64 = 0.44;
/// Rise per tile beyond which a slope cannot be walked.
const STEEPEST_WALK: f64 = 0.07;
/// The furthest that raised ground is pushed up the screen, in pixels.
pub const MAX_LIFT: i64 = 72;

/// Whether a spot, in tiles, is too steep to walk, grow or pave on.
pub fn is_steep(world: &WorldGen, x: f64, y: f64, elevation: f64) -> bool {
    if elevation > MOUNTAIN_LEVEL {
        return true;
    }

    if elevation <= LEVEL_GROUND {
        return false;
    }

    let east = world.fields(x + 0.6, y).elevation;
    let west = world.fields(x - 0.6, y).elevation;
    let south = world.fields(x, y + 0.6).elevation;
    let north = world.fields(x, y - 0.6).elevation;

    libm::hypot(east - west, south - north) / 1.2 > STEEPEST_WALK
}

/// How far up the screen ground of a height is drawn, in pixels.
pub fn mountain_lift(elevation: f64) -> i64 {
    let rise = elevation - HILL_LEVEL - 0.04;

    if rise <= 0.0 {
        return 0;
    }

    // Eases in gently at the foothills.
    let eased = if rise < 0.1 {
        rise * rise / 0.2
    } else {
        rise - 0.05
    };

    (js::round(eased * 82.0) as i64).min(MAX_LIFT)
}
