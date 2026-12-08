//! Roads and floors, painted over the land as the web game paints them: roads are strips with rounded joins
//! that run between neighbouring tiles, corner to corner too, and floors are soft patches that run together
//! with them. The paintwork is kept in square blocks, and a block is painted again only when what lies on it
//! changes.

use std::{
    collections::{BTreeMap, BTreeSet},
    sync::Arc,
};

use civ_content::building::{BuildingKind, Placement};
use civ_core::rng::hash3;
use civ_sim::{Sim, Tile, grid::doorstep};
use civ_world::TILE;

use crate::{PLAIN, Quad, TextureKey, camera::View, paving::colours::Rgb};

mod colours;

/// The side of a block, in tiles and in pixels.
const BLOCK: i64 = 16;
const SIDE: i64 = BLOCK * TILE;
/// How far, in tiles, what is laid on one tile can change the paint of another.
const SPILL: i64 = 2;
/// Half the width of a road, how widely inner corners are rounded, and how far trodden ground spreads beyond
/// a floor, in pixels.
const HALF_WIDTH: f64 = 5.5;
const ROUNDING: f64 = 5.0;
const APRON: f64 = 1.5;

/// A straight piece of road, from one point to another, in pixels.
type Segment = (f64, f64, f64, f64);

/// What lies on the ground, as the painter asks about it.
#[derive(Debug, Default)]
struct Laid {
    /// Roads and floors by tile, with their grade.
    roads: BTreeMap<Tile, u8>,
    floors: BTreeMap<Tile, u8>,
    /// Where entrances open onto a tile, in pixels.
    doors: BTreeMap<Tile, Vec<(f64, f64)>>,
}

/// The tiles under a campfire that stands in the middle of paving, which then runs beneath it.
fn hearth_ground(sim: &Sim) -> BTreeSet<Tile> {
    sim.grid
        .buildings
        .values()
        .filter(|building| building.kind == BuildingKind::Campfire)
        .filter(|building| {
            let area = building.area;
            let paved = (area.x - 1..=area.x + area.width)
                .flat_map(|x| [Tile::new(x, area.y - 1), Tile::new(x, area.y + area.height)])
                .filter(|tile| sim.grid.roads.contains_key(tile))
                .count();

            paved >= area.width as usize
        })
        .flat_map(|building| building.area.tiles())
        .collect()
}

/// The point a path runs up to at a building's way in, a little in under the doorway.
fn entrance(building: &civ_sim::grid::Building) -> (f64, f64) {
    use civ_content::facing::Facing;

    let area = building.area;
    let door = f64::from(building.kind.door().unwrap_or(0));
    let (left, top) = ((area.x * TILE) as f64, (area.y * TILE) as f64);
    let (across, deep) = ((area.width * TILE) as f64, (area.height * TILE) as f64);

    match building.facing {
        Facing::South => (left + across / 2.0 + door, top + deep - 9.0),
        Facing::North => (left + across / 2.0 - door, top + 2.0),
        Facing::West => (left + 8.0, top + deep / 2.0 + 4.0),
        Facing::East => (left + across - 8.0, top + deep / 2.0 + 4.0),
    }
}

impl Laid {
    fn of(sim: &Sim) -> Self {
        let mut laid = Self {
            roads: sim.grid.roads.clone(),
            floors: sim.grid.floors.clone(),
            doors: BTreeMap::new(),
        };

        for tile in hearth_ground(sim) {
            laid.roads.entry(tile).or_insert(1);
        }

        for building in sim.grid.buildings.values() {
            if building.kind.placement() != Placement::Foundation {
                continue;
            }

            let step = doorstep(building.kind, building.area, building.facing);

            if laid.roads.contains_key(&step) {
                laid.doors.entry(step).or_default().push(entrance(building));
            }
        }

        laid
    }

    fn road(&self, tile: Tile) -> bool {
        self.roads.contains_key(&tile)
    }

    fn floor(&self, tile: Tile) -> bool {
        self.floors.contains_key(&tile)
    }

    /// The pieces of road that start on a tile: to its neighbours east and south, and to those at its lower
    /// corners where no straight way already joins the two.
    fn pieces(&self, tile: Tile, into: &mut Vec<Segment>) {
        if !self.road(tile) {
            return;
        }

        let (x, y) = middle(tile);
        let side = TILE as f64;
        let mut link = |dx: i64, dy: i64| {
            into.push((x, y, x + dx as f64 * side, y + dy as f64 * side));
        };

        link(0, 0);

        if self.road(tile.moved(1, 0)) {
            link(1, 0);
        }

        if self.road(tile.moved(0, 1)) {
            link(0, 1);
        }

        for sx in [-1, 1] {
            if self.road(tile.moved(sx, 1)) && !self.road(tile.moved(sx, 0)) && !self.road(tile.moved(0, 1)) {
                link(sx, 1);
            }
        }
    }

    /// The best grade on a tile, or failing that around it.
    fn grade(grades: &BTreeMap<Tile, u8>, tile: Tile) -> u8 {
        grades.get(&tile).copied().unwrap_or_else(|| {
            around(tile)
                .filter_map(|near| grades.get(&near).copied())
                .max()
                .unwrap_or(0)
        })
    }
}

fn middle(tile: Tile) -> (f64, f64) {
    (
        ((tile.x * TILE) + TILE / 2) as f64,
        ((tile.y * TILE) + TILE / 2) as f64,
    )
}

/// A tile and the eight about it.
fn around(tile: Tile) -> impl Iterator<Item = Tile> {
    (-1..=1).flat_map(move |dy| (-1..=1).map(move |dx| tile.moved(dx, dy)))
}

fn distance((x, y): (f64, f64), (x1, y1, x2, y2): Segment) -> f64 {
    let (dx, dy) = (x2 - x1, y2 - y1);
    let length = dx * dx + dy * dy;
    let along = if length > 0.0 {
        (((x - x1) * dx + (y - y1) * dy) / length).clamp(0.0, 1.0)
    } else {
        0.0
    };

    libm::hypot(x - x1 - dx * along, y - y1 - dy * along)
}

/// How far a point lies outside the square of a tile whose top left corner is given.
fn outside((x, y): (f64, f64), (left, top): (f64, f64)) -> f64 {
    let side = TILE as f64;
    let dx = (left - x).max(0.0).max(x - left - side);
    let dy = (top - y).max(0.0).max(y - top - side);

    libm::hypot(dx, dy)
}

/// What is near one tile, gathered once for all of its pixels.
#[derive(Debug, Default)]
struct Near {
    pieces: Vec<Segment>,
    /// The pieces among them that run up to an entrance.
    doorways: Vec<Segment>,
    /// Four road tiles in a square merge into paved ground: the corner each such square is measured from.
    plazas: Vec<(f64, f64)>,
    floored: bool,
}

impl Near {
    fn of(laid: &Laid, tile: Tile) -> Self {
        let mut near = Self::default();

        for next in around(tile) {
            laid.pieces(next, &mut near.pieces);

            let (x, y) = middle(next);

            for &(door_x, door_y) in laid.doors.get(&next).into_iter().flatten() {
                near.doorways.push((x, y, door_x, door_y));
            }

            let square = [(0, 0), (1, 0), (0, 1), (1, 1)];

            if square.iter().all(|&(dx, dy)| laid.road(next.moved(dx, dy))) {
                near.plazas.push((x, y));
            }

            near.floored |= laid.floor(next);
        }

        near.pieces.extend_from_slice(&near.doorways);

        near
    }

    /// How far outside the road a point lies, negative on it, with rounded joins.
    fn road_edge(&self, at: (f64, f64)) -> f64 {
        let (mut first, mut second) = (f64::INFINITY, f64::INFINITY);

        for &piece in &self.pieces {
            let away = distance(at, piece);

            if away < first - 0.01 {
                second = first;
                first = away;
            } else if away < second && away > first + 0.01 {
                second = away;
            }
        }

        let overlap = (ROUNDING - (second - first)).max(0.0) / ROUNDING;
        let edge = first - overlap * overlap * ROUNDING * 0.3 - HALF_WIDTH;

        self.plazas
            .iter()
            .fold(edge, |edge, &plaza| edge.min(outside(at, plaza) - HALF_WIDTH))
    }
}

/// How far outside the floors a point lies, negative on them.
fn floor_edge(laid: &Laid, (x, y): (f64, f64)) -> f64 {
    let side = TILE as f64;
    let tile = Tile::new((x / side).floor() as i64, (y / side).floor() as i64);

    if !laid.floor(tile) {
        return around(tile)
            .filter(|&near| laid.floor(near))
            .map(|near| outside((x, y), ((near.x * TILE) as f64, (near.y * TILE) as f64)) - APRON)
            .fold(f64::INFINITY, f64::min);
    }

    // Inside: how close is the nearest open side?
    let (left, top) = ((tile.x * TILE) as f64, (tile.y * TILE) as f64);
    let sides = [
        (-1, 0, x - left),
        (1, 0, left + side - x),
        (0, -1, y - top),
        (0, 1, top + side - y),
    ];
    let inside = sides
        .into_iter()
        .filter(|&(dx, dy, _)| !laid.floor(tile.moved(dx, dy)))
        .map(|(_, _, away)| away)
        .fold(side, f64::min);

    -inside - APRON
}

/// One block's pixels as they are painted.
struct Canvas {
    rgba: Vec<u8>,
}

impl Canvas {
    /// Lays a colour over a pixel, as thickly as `alpha` says.
    fn over(&mut self, at: usize, colour: Rgb, alpha: f64) {
        let pixel = &mut self.rgba[at * 4..at * 4 + 4];
        let under = f64::from(pixel[3]) / 255.0;
        let all = alpha + under * (1.0 - alpha);

        for (held, new) in pixel.iter_mut().zip(colour) {
            let mixed = (f64::from(new) * alpha + f64::from(*held) * under * (1.0 - alpha)) / all;

            *held = mixed.round() as u8;
        }

        pixel[3] = (all * 255.0).round() as u8;
    }
}

/// How the edge of a road wanders.
fn road_wobble(x: f64, y: f64) -> f64 {
    libm::sin(x * 0.23 + y * 0.09) * 0.8 + libm::sin(y * 0.31) * 0.6
}

fn road_pixel(
    laid: &Laid,
    near: &Near,
    tile: Tile,
    (x, y): (i64, i64),
    doorways_only: bool,
) -> Option<(Rgb, f64)> {
    if near.pieces.is_empty() {
        return None;
    }

    let at = (x as f64 + 0.5, y as f64 + 0.5);
    let wobble = road_wobble(x as f64, y as f64);
    let edge = near.road_edge(at) + wobble;

    if edge > 2.5 {
        return None;
    }

    // Once floors are down, only the paths up to entrances are drawn again, so that none is buried.
    let doorway = || {
        near.doorways
            .iter()
            .any(|&piece| distance(at, piece) - HALF_WIDTH + wobble <= 2.5)
            && floor_edge(laid, at) <= 3.0
    };

    if doorways_only && !doorway() {
        return None;
    }

    let colour = colours::road(Laid::grade(&laid.roads, tile), (x, y), edge);
    let alpha = if edge > 1.2 {
        0.35
    } else if edge > 0.0 {
        0.72
    } else {
        1.0
    };

    Some((colour, alpha))
}

fn floor_pixel(laid: &Laid, near: &Near, tile: Tile, (x, y): (i64, i64)) -> Option<(Rgb, f64)> {
    if !near.floored {
        return None;
    }

    let (px, py) = (x as f64, y as f64);
    let wobble = libm::sin(px * 0.37 + py * 0.13) * 0.9 + libm::sin(py * 0.43 - px * 0.11) * 0.7;
    let edge = floor_edge(laid, (px + 0.5, py + 0.5)) + wobble;

    if edge > 2.0 {
        return None;
    }

    let grade = Laid::grade(&laid.floors, tile);

    // Made floors have a crisp edge instead of trodden earth.
    if grade > 1 {
        return (edge <= 0.5).then(|| (colours::floor(grade, (x, y), edge), 1.0));
    }

    if let Some(stone) = colours::edging((x, y), edge) {
        return Some((stone, 1.0));
    }

    let alpha = if edge > 1.0 {
        0.3
    } else if edge > 0.0 {
        0.55
    } else if edge > -3.0 {
        0.75
    } else {
        0.88
    };

    Some((colours::earth((x, y), edge), alpha))
}

/// Paints one block: roads, then floors over them, then the paths to doors once more.
fn paint(laid: &Laid, (column, row): (i64, i64)) -> Vec<u8> {
    let mut canvas = Canvas {
        rgba: vec![0; (SIDE * SIDE * 4) as usize],
    };

    for down in 0..BLOCK {
        for across in 0..BLOCK {
            let tile = Tile::new(column * BLOCK + across, row * BLOCK + down);
            let near = Near::of(laid, tile);

            if near.pieces.is_empty() && !near.floored {
                continue;
            }

            for dy in 0..TILE {
                for dx in 0..TILE {
                    let at = ((down * TILE + dy) * SIDE + across * TILE + dx) as usize;
                    let world = (tile.x * TILE + dx, tile.y * TILE + dy);
                    let layers = [
                        road_pixel(laid, &near, tile, world, false),
                        floor_pixel(laid, &near, tile, world),
                        near.floored
                            .then(|| road_pixel(laid, &near, tile, world, true))
                            .flatten(),
                    ];

                    for (colour, alpha) in layers.into_iter().flatten() {
                        canvas.over(at, colour, alpha);
                    }
                }
            }
        }
    }

    canvas.rgba
}

/// A painted block, ready to draw.
#[derive(Debug, Clone)]
pub struct Patch {
    key: TextureKey,
    rgba: Arc<Vec<u8>>,
    x: i64,
    y: i64,
}

impl Patch {
    pub fn picture(&self) -> (TextureKey, (u32, u32), &[u8]) {
        (self.key, (SIDE as u32, SIDE as u32), &self.rgba)
    }

    pub fn quad(&self) -> Quad {
        Quad {
            texture: self.key,
            source: (0, 0),
            x: self.x,
            y: self.y,
            width: SIDE as u32,
            height: SIDE as u32,
            flip: false,
            lean: 0.0,
            tint: PLAIN,
            outline: false,
        }
    }
}

/// For each block with anything on it, a number that changes whenever what shows on it does.
fn stamps(laid: &Laid) -> BTreeMap<(i64, i64), u64> {
    let mut stamps = BTreeMap::new();
    let mut mark = |tile: Tile, what: i64| {
        let value = u64::from(hash3(tile.x, tile.y, what)) << 32 | u64::from(hash3(what, tile.x, tile.y));
        let columns = (tile.x - SPILL).div_euclid(BLOCK)..=(tile.x + SPILL).div_euclid(BLOCK);

        for row in (tile.y - SPILL).div_euclid(BLOCK)..=(tile.y + SPILL).div_euclid(BLOCK) {
            for column in columns.clone() {
                let stamp: &mut u64 = stamps.entry((column, row)).or_default();

                *stamp = stamp.wrapping_add(value);
            }
        }
    };

    for (&tile, &grade) in &laid.roads {
        mark(tile, i64::from(grade));
    }

    for (&tile, &grade) in &laid.floors {
        mark(tile, 16 + i64::from(grade));
    }

    for (&tile, doors) in &laid.doors {
        for &(x, y) in doors {
            mark(tile, 64 + x as i64 * 4096 + y as i64);
        }
    }

    stamps
}

/// The blocks painted so far.
#[derive(Debug, Default)]
pub struct Paving {
    painted: BTreeMap<(i64, i64), Patch>,
}

impl Paving {
    /// The paintwork a view shows, painting what has changed.
    pub fn visible(&mut self, sim: &Sim, view: &View) -> Vec<Patch> {
        let laid = Laid::of(sim);
        let wanted = stamps(&laid);
        let columns = view.left.div_euclid(SIDE)..=(view.left + i64::from(view.scene.0)).div_euclid(SIDE);
        let rows = view.top.div_euclid(SIDE)..=(view.top + i64::from(view.scene.1)).div_euclid(SIDE);
        let mut shown = Vec::new();

        self.painted.retain(|block, _| wanted.contains_key(block));

        for (&(column, row), &stamp) in &wanted {
            if !columns.contains(&column) || !rows.contains(&row) {
                continue;
            }

            let key = TextureKey::Paving { column, row, stamp };
            let patch = self.painted.entry((column, row)).or_insert_with(|| Patch {
                key,
                rgba: Arc::new(paint(&laid, (column, row))),
                x: column * SIDE,
                y: row * SIDE,
            });

            if patch.key != key {
                patch.key = key;
                patch.rgba = Arc::new(paint(&laid, (column, row)));
            }

            shown.push(patch.clone());
        }

        shown
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// How thickly a pixel of the first block is painted.
    fn paint_at(painted: &[u8], (x, y): (i64, i64)) -> u8 {
        painted[((y * SIDE + x) * 4 + 3) as usize]
    }

    #[test]
    fn roads_meeting_at_a_corner_run_through_it() {
        let mut laid = Laid::default();

        for step in 2..6 {
            laid.roads.insert(Tile::new(step, step), 1);
        }

        let painted = paint(&laid, (0, 0));

        // All along the diagonal, from the middle of the first tile to the middle of the last.
        for at in 2 * TILE + 8..5 * TILE + 8 {
            assert_eq!(paint_at(&painted, (at, at)), 255, "a gap at {at}");
        }

        // And nothing a tile to the side of it.
        assert_eq!(paint_at(&painted, (4 * TILE + 8, 2 * TILE + 8)), 0);
    }

    #[test]
    fn a_block_changes_its_stamp_only_when_what_lies_on_it_does() {
        let mut laid = Laid::default();

        laid.roads.insert(Tile::new(3, 3), 1);

        let before = stamps(&laid);

        laid.roads.insert(Tile::new(40, 40), 1);

        assert_eq!(stamps(&laid)[&(0, 0)], before[&(0, 0)]);

        laid.roads.insert(Tile::new(3, 3), 2);

        assert_ne!(stamps(&laid)[&(0, 0)], before[&(0, 0)]);
    }
}
