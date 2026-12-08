//! A road being drawn out: pressed where it starts, it shows the way to wherever the pointer is, and is
//! ordered whole when the button is let go.

use civ_sim::{
    Sim, Tile,
    path::{find_path, road_cost},
};

/// How many tiles are looked at for a way.
const BUDGET: usize = 6000;

#[derive(Debug)]
pub(crate) struct Route {
    start: Tile,
    /// The tiles the road would take, the start first.
    pub(crate) tiles: Vec<Tile>,
}

impl Route {
    pub(crate) fn from(sim: &Sim, start: Tile) -> Self {
        let tiles = if sim.grid.can_pave(&sim.terrain, start) {
            vec![start]
        } else {
            Vec::new()
        };

        Self { start, tiles }
    }

    /// Leads the road to a tile. Where there is no way there, the last route that worked stays on offer.
    pub(crate) fn lead(&mut self, sim: &Sim, to: Tile) {
        if to == self.start {
            *self = Self::from(sim, to);
        } else if self.tiles.last() != Some(&to)
            && let Some(way) = find_path(self.start, to, road_cost(&sim.grid, &sim.terrain), BUDGET)
        {
            self.tiles = std::iter::once(self.start).chain(way).collect();
        }
    }
}
