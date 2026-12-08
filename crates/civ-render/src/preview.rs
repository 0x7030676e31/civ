//! Something to look at until there is a village: the hide tent from every side and a forager walking round
//! them. It goes when building arrives (milestone 3).

use civ_content::facing::Facing;

use crate::sprites::{Placed, Sprite};

/// Open ground the preview needs, in tiles to either side of its spot and above and below it.
pub const ROOM: (i64, i64) = (14, 5);
/// Between the middles of neighbouring tents, in art pixels.
const APART: i64 = 96;
/// The forager's round: half its width, and how far behind and in front of the tents it runs.
const HALF_WIDTH: i64 = 200;
const BEHIND: i64 = 14;
const IN_FRONT: i64 = 26;
/// Art pixels a second.
const PACE: f64 = 24.0;

/// Where the forager is after some seconds, going round the row of tents.
fn walker((x, y): (i64, i64), seconds: f64) -> Placed {
    let (across, deep) = (2 * HALF_WIDTH, BEHIND + IN_FRONT);
    let walked = (seconds * PACE) as i64 % (2 * (across + deep));

    let (facing, dx, dy) = if walked < across {
        (Facing::East, walked - HALF_WIDTH, IN_FRONT)
    } else if walked < across + deep {
        (Facing::North, HALF_WIDTH, IN_FRONT - (walked - across))
    } else if walked < 2 * across + deep {
        (Facing::West, HALF_WIDTH - (walked - across - deep), -BEHIND)
    } else {
        (Facing::South, -HALF_WIDTH, walked - 2 * across - deep - BEHIND)
    };

    Placed::new(Sprite::Forager(facing), x + dx, y + dy)
}

/// Whether a plant at a spot of the world would crowd the preview about `(x, y)`.
pub fn crowds((x, y): (i64, i64), plant_x: i64, plant_y: i64) -> bool {
    let across = (plant_x - x) as f64 / (HALF_WIDTH + 20) as f64;
    let down = (plant_y - y) as f64 / (IN_FRONT + 30) as f64;

    across * across + down * down < 1.0
}

/// The preview about a spot of the world, at a moment.
pub fn placed(spot: (i64, i64), seconds: f64) -> Vec<Placed> {
    let tents = Facing::ALL.into_iter().enumerate().map(|(index, facing)| {
        let x = spot.0 + index as i64 * APART - APART * 3 / 2;

        Placed::new(Sprite::HideTent(facing), x, spot.1)
    });

    tents.chain([walker(spot, seconds)]).collect()
}
