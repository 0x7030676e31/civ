//! Moving over the ground along a path of tiles.

use civ_content::facing::Facing;
use civ_core::math::smooth;
use civ_world::TILE;

use crate::{
    grid::Grid,
    path::{find_path, large_cost, walk_cost},
    terrain::Terrain,
    tiles::Tile,
};

/// How quickly a walker changes pace and turns.
const PACE_RATE: f64 = 8.0;
const TURN_RATE: f64 = 10.0;
/// How much faster each grade of road is walked, by grade.
const ROAD_PACE: [f64; 4] = [1.0, 1.0, 1.18, 1.35];
/// How far to look for a way out from under something built overhead, in tiles.
const ESCAPE: i64 = 12;
/// Offsets within a tile that a walker may aim for, to pass between trunks.
const GAPS: [(f64, f64); 5] = [(0.0, 0.0), (-5.0, -4.0), (5.0, -4.0), (-5.0, 4.0), (5.0, 4.0)];

/// The tile a position in pixels is on.
pub fn tile_of(x: f64, y: f64) -> Tile {
    Tile::new((x / TILE as f64).floor() as i64, (y / TILE as f64).floor() as i64)
}

/// The middle of a tile, in pixels.
pub fn middle_of(tile: Tile) -> (f64, f64) {
    (
        (tile.x * TILE + TILE / 2) as f64,
        (tile.y * TILE + TILE / 2) as f64,
    )
}

/// The first answer found visiting tiles in growing squares about a centre.
pub fn search_outward<T>(centre: Tile, radius: i64, mut visit: impl FnMut(Tile) -> Option<T>) -> Option<T> {
    for ring in 0..=radius {
        for dy in -ring..=ring {
            // Only the outline of each square is new.
            let step = if dy.abs() == ring { 1 } else { (ring * 2).max(1) };
            let mut dx = -ring;

            while dx <= ring {
                if let Some(found) = visit(centre.moved(dx, dy)) {
                    return Some(found);
                }

                dx += step;
            }
        }
    }

    None
}

#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct Walker {
    pub x: f64,
    pub y: f64,
    /// Pixels a second on open ground.
    speed: f64,
    /// Which way it is turned, for its picture.
    pub facing: Facing,
    /// Present speed as a share of top speed, eased towards what the ground allows.
    pace: f64,
    /// The points still to walk through, the next one last, with the tile each is on.
    path: Vec<((f64, f64), Tile)>,
    heading: (f64, f64),
    /// The share of its pace that hunger or hurt allows.
    pub footing: f64,
    /// How far it went in the last step, for drawing it between steps.
    #[serde(skip)]
    moved: (f64, f64),
}

/// The point to walk through on a tile: between the trunks if trees stand on it.
fn waypoint(grid: &Grid, terrain: &Terrain, tile: Tile) -> (f64, f64) {
    let (x, y) = middle_of(tile);

    if grid.is_paved(tile) || grid.trees_on(terrain, tile) == 0 {
        return (x, y);
    }

    let ground = terrain.at(tile);
    let room = |(dx, dy): (f64, f64)| {
        ground
            .plants
            .iter()
            .filter(|plant| !grid.is_plant_removed(plant.kind, plant.x, plant.y))
            .map(|plant| libm::hypot(plant.x as f64 - x - dx, plant.y as f64 - y - dy))
            .fold(f64::INFINITY, f64::min)
    };
    let mut best = (GAPS[0], room(GAPS[0]));

    for gap in &GAPS[1..] {
        let found = room(*gap);

        if found > best.1 {
            best = (*gap, found);
        }
    }

    (x + best.0.0, y + best.0.1)
}

impl Walker {
    pub fn new(tile: Tile, speed: f64) -> Self {
        let (x, y) = middle_of(tile);

        Self {
            x,
            y,
            speed,
            facing: Facing::South,
            pace: 0.0,
            path: Vec::new(),
            heading: (0.0, 1.0),
            footing: 1.0,
            moved: (0.0, 0.0),
        }
    }

    /// Whether it is turned more to the left than the right, for pictures that only face the two ways.
    pub fn leftward(&self) -> bool {
        self.heading.0 < 0.0
    }

    /// Where it is to be drawn when the screen has got so far, from 0 to 1, between the last step and this
    /// one.
    pub fn shown(&self, between: f64) -> (f64, f64) {
        let behind = 1.0 - between;

        (self.x - self.moved.0 * behind, self.y - self.moved.1 * behind)
    }

    /// Forgets how far it went, as a new step begins.
    pub(crate) fn settle(&mut self) {
        self.moved = (0.0, 0.0);
    }

    pub fn tile(&self) -> Tile {
        tile_of(self.x, self.y)
    }

    pub fn is_moving(&self) -> bool {
        !self.path.is_empty()
    }

    pub fn stop(&mut self) {
        self.path.clear();
    }

    /// Plans a route to a tile. Says whether there is one.
    pub fn go_to(&mut self, grid: &Grid, terrain: &Terrain, target: Tile, budget: usize) -> bool {
        let route = find_path(self.tile(), target, walk_cost(grid, terrain), budget);

        self.follow(grid, terrain, route)
    }

    /// The same for a large animal, which dense forest shuts out.
    pub(crate) fn go_to_as_large(
        &mut self,
        grid: &Grid,
        terrain: &Terrain,
        target: Tile,
        budget: usize,
    ) -> bool {
        let route = find_path(self.tile(), target, large_cost(grid, terrain), budget);

        self.follow(grid, terrain, route)
    }

    fn follow(&mut self, grid: &Grid, terrain: &Terrain, route: Option<Vec<Tile>>) -> bool {
        let Some(tiles) = route else {
            return false;
        };

        if tiles.is_empty() {
            return false;
        }

        self.path = tiles
            .into_iter()
            .rev()
            .map(|tile| (waypoint(grid, terrain, tile), tile))
            .collect();

        true
    }

    /// Turns to look at a spot in the world.
    pub fn look_at(&mut self, x: f64, y: f64) {
        let (dx, dy) = (x - self.x, y - self.y);

        self.facing = if dx.abs() >= dy.abs() * 0.7 {
            if dx < 0.0 { Facing::West } else { Facing::East }
        } else if dy < 0.0 {
            Facing::North
        } else {
            Facing::South
        };
        self.heading = match self.facing {
            Facing::West => (-1.0, 0.0),
            Facing::East => (1.0, 0.0),
            Facing::North => (0.0, -1.0),
            Facing::South => (0.0, 1.0),
        };
    }

    /// Heads for the nearest open tile if a building now stands where it is.
    fn escape(&mut self, grid: &Grid, terrain: &Terrain) {
        let here = self.tile();

        if grid.obstacle_at(here).is_none() || self.path.len() == 1 {
            return;
        }

        let cost = walk_cost(grid, terrain);
        let out = search_outward(here, ESCAPE, |tile| cost(tile).map(|_| tile));

        if let Some(out) = out {
            self.path = vec![(middle_of(out), out)];
        }
    }

    pub fn update(&mut self, grid: &Grid, terrain: &Terrain, seconds: f64) {
        self.escape(grid, terrain);

        let Some(&((to_x, to_y), tile)) = self.path.last() else {
            self.pace = smooth(self.pace, 0.0, PACE_RATE, seconds);

            return;
        };
        let cost = walk_cost(grid, terrain);

        // Something may have been built across the route since it was planned.
        if cost(tile).is_none() {
            self.stop();

            return;
        }

        let here = self.tile();
        let ground = cost(here).map_or(1.0, |cost| 1.0 / cost.clamp(0.75, 2.6));
        let road = ROAD_PACE[usize::from(grid.roads.get(&here).copied().unwrap_or(0)).min(3)];

        self.pace = smooth(self.pace, ground * road, PACE_RATE, seconds);

        let (dx, dy) = (to_x - self.x, to_y - self.y);
        let distance = libm::hypot(dx, dy);
        let step = self.speed * self.pace * self.footing * seconds;

        if distance <= step.max(0.5) {
            (self.x, self.y) = (to_x, to_y);
            self.path.pop();

            return;
        }

        self.moved = (dx / distance * step, dy / distance * step);
        self.x += self.moved.0;
        self.y += self.moved.1;
        self.face(dx / distance, dy / distance, seconds);
    }

    /// Turns the picture towards the way it is going, without flickering on zigzags.
    fn face(&mut self, x: f64, y: f64, seconds: f64) {
        self.heading.0 = smooth(self.heading.0, x, TURN_RATE, seconds);
        self.heading.1 = smooth(self.heading.1, y, TURN_RATE, seconds);

        let (across, down) = self.heading;
        // A margin in favour of the present view stops diagonal walkers from swapping to and fro.
        let bias = if matches!(self.facing, Facing::West | Facing::East) {
            0.65
        } else {
            1.05
        };

        self.facing = if across.abs() > down.abs() * bias {
            if across < 0.0 { Facing::West } else { Facing::East }
        } else if down < 0.0 {
            Facing::North
        } else {
            Facing::South
        };
    }
}
