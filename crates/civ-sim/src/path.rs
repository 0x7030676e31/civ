//! The cheapest way across the grid.

use std::{
    cmp::Reverse,
    collections::{BTreeMap, BTreeSet, BinaryHeap, VecDeque},
};

use crate::{grid::Grid, terrain::Terrain, tiles::Tile};

/// The cost of the cheapest kind of step, which the guess at what remains is counted in.
const ROAD_COST: f64 = 0.7;
/// The most tiles a closed in spot may have and still be spotted cheaply.
const POCKET: usize = 160;
/// The search budget beyond which it is worth looking for such a pocket first.
const LONG: usize = 1000;

const NEIGHBOURS: [(i64, i64); 8] = [
    (1, 0),
    (-1, 0),
    (0, 1),
    (0, -1),
    (1, 1),
    (1, -1),
    (-1, 1),
    (-1, -1),
];

/// What it costs to step onto a tile; none if it cannot be entered.
pub trait Cost: Fn(Tile) -> Option<f64> {}
impl<F: Fn(Tile) -> Option<f64>> Cost for F {}

/// The cost used to route a new road: follow what there is, and prefer open level ground.
pub fn road_cost<'a>(grid: &'a Grid, terrain: &'a Terrain) -> impl Cost + 'a {
    move |tile| {
        if !grid.can_pave(terrain, tile) {
            return None;
        }

        if grid.is_paved(tile) {
            return Some(0.6);
        }

        let trees = f64::from(grid.trees_on(terrain, tile));

        Some(1.0 + trees * 0.2 + if terrain.at(tile).level { 0.0 } else { 0.8 })
    }
}

/// Trees on a tile and the eight about it from which a forest is too dense for large animals.
const DENSE_FOREST: u32 = 9;

/// What a step costs a large animal: as somebody walking, but dense forest is closed to it.
pub fn large_cost<'a>(grid: &'a Grid, terrain: &'a Terrain) -> impl Cost + 'a {
    let walk = walk_cost(grid, terrain);

    move |tile| {
        let cost = walk(tile)?;

        if grid.is_paved(tile) {
            return Some(cost);
        }

        let trees: u32 = (-1..=1)
            .flat_map(|dy| (-1..=1).map(move |dx| tile.moved(dx, dy)))
            .map(|near| u32::from(grid.trees_on(terrain, near)))
            .sum();

        (trees < DENSE_FOREST).then_some(cost)
    }
}

/// What a step costs somebody walking: water, cliffs and buildings are closed.
pub fn walk_cost<'a>(grid: &'a Grid, terrain: &'a Terrain) -> impl Cost + 'a {
    move |tile| {
        let ground = terrain.at(tile);

        if ground.water || ground.steep || grid.obstacle_at(tile).is_some() {
            return None;
        }

        if grid.is_paved(tile) {
            return Some(ROAD_COST);
        }

        let trees = f64::from(grid.trees_on(terrain, tile));

        Some(1.0 + trees * 0.55 + if ground.level { 0.0 } else { 0.35 })
    }
}

fn octile(from: Tile, to: Tile) -> f64 {
    let (dx, dy) = ((from.x - to.x).abs() as f64, (from.y - to.y).abs() as f64);

    dx.max(dy) + (std::f64::consts::SQRT_2 - 1.0) * dx.min(dy)
}

/// Whether the target sits in a small enclosed space without the start in it. Looking from the target's side
/// finds that out far sooner than a search that wanders the whole country first.
fn shut_in(from: Tile, to: Tile, cost: &impl Cost) -> bool {
    let mut seen = BTreeSet::from([to]);
    let mut queue = VecDeque::from([to]);

    while let Some(tile) = queue.pop_front() {
        if tile == from {
            return false;
        }

        for &(dx, dy) in &NEIGHBOURS[..4] {
            let next = tile.moved(dx, dy);

            if !seen.contains(&next) && cost(next).is_some() {
                if seen.len() >= POCKET {
                    return false;
                }

                seen.insert(next);
                queue.push_back(next);
            }
        }
    }

    true
}

/// An entry of the search, ordered by what it promises. Ties go to the one put in first, so that the answer
/// never depends on how the queue is built.
#[derive(Debug, PartialEq)]
struct Open {
    priority: f64,
    order: u64,
    cost: f64,
    tile: Tile,
}

impl Eq for Open {}

impl Ord for Open {
    fn cmp(&self, other: &Self) -> std::cmp::Ordering {
        self.priority
            .total_cmp(&other.priority)
            .then(self.order.cmp(&other.order))
    }
}

impl PartialOrd for Open {
    fn partial_cmp(&self, other: &Self) -> Option<std::cmp::Ordering> {
        Some(self.cmp(other))
    }
}

/// A* in eight directions, never cutting past a blocked corner. Returns the tiles after `from` up to and
/// including `to`, or none if no way was found within the budget of tiles looked at.
pub fn find_path(from: Tile, to: Tile, cost: impl Cost, budget: usize) -> Option<Vec<Tile>> {
    cost(to)?;

    if budget > LONG && shut_in(from, to, &cost) {
        return None;
    }

    // For each tile reached: the cheapest cost so far, and where it was reached from.
    let mut best: BTreeMap<Tile, (f64, Tile)> = BTreeMap::from([(from, (0.0, from))]);
    let mut open = BinaryHeap::new();
    let mut order = 0;

    open.push(Reverse(Open {
        priority: 0.0,
        order,
        cost: 0.0,
        tile: from,
    }));

    for _ in 0..budget {
        let Reverse(node) = open.pop()?;

        if node.tile == to {
            let mut path = Vec::new();
            let mut step = to;

            while step != from {
                path.push(step);
                step = best[&step].1;
            }

            path.reverse();

            return Some(path);
        }

        for (dx, dy) in NEIGHBOURS {
            let next = node.tile.moved(dx, dy);
            let Some(enter) = cost(next) else { continue };
            let diagonal = dx != 0 && dy != 0;

            if diagonal && (cost(node.tile.moved(dx, 0)).is_none() || cost(node.tile.moved(0, dy)).is_none())
            {
                continue;
            }

            let length = if diagonal { std::f64::consts::SQRT_2 } else { 1.0 };
            let reached = node.cost + enter * length;

            if best.get(&next).is_some_and(|&(known, _)| reached >= known) {
                continue;
            }

            best.insert(next, (reached, node.tile));
            order += 1;
            open.push(Reverse(Open {
                priority: reached + octile(next, to) * ROAD_COST,
                order,
                cost: reached,
                tile: next,
            }));
        }
    }

    None
}
