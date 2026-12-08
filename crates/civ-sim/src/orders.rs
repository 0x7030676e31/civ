//! Work the player has ordered on the ground: paving to lay or take up, tiles to clear, and the trees and
//! boulders that stand in the way of any of it.

use civ_content::{building::Surface, plant::PlantKind};
use civ_world::{TILE, vegetation::Planting};

use crate::{
    grid::{CROWN, Grid, HEIGHTS, LINK_REACH, Order, Plan, distance_to_segment},
    terrain::Terrain,
    tiles::{Area, Tile},
};

/// Whether a plant is one that somebody has to take down: ground cover is walked over.
fn solid(plant: &Planting) -> bool {
    plant.kind.is_tree() || plant.kind == PlantKind::Rock
}

impl Grid {
    /// The trees and boulders rooted on a tile and still standing.
    pub fn standing_on(&self, terrain: &Terrain, tile: Tile) -> Vec<Planting> {
        terrain
            .at(tile)
            .plants
            .iter()
            .filter(|plant| solid(plant) && !self.is_plant_removed(plant.kind, plant.x, plant.y))
            .copied()
            .collect()
    }

    fn will_pave(&self, tile: Tile) -> bool {
        self.roads.contains_key(&tile)
            || matches!(self.plans.get(&tile), Some(Plan::Lay(surface)) if surface.is_road())
    }

    /// What stands in the way of using an area, counting crowns that would hang over it, and for a road the
    /// diagonal stretches that would leave it.
    pub fn obstructions(&self, terrain: &Terrain, area: Area, road: bool) -> Vec<Planting> {
        let middle = |tile: i64| (tile as f64 + 0.5) * TILE as f64;
        let mut links = Vec::new();

        if road {
            let tile = Tile::new(area.x, area.y);

            for (sx, sy) in [(-1, -1), (-1, 1), (1, -1), (1, 1)] {
                if self.will_pave(tile.moved(sx, sy))
                    && !self.will_pave(tile.moved(sx, 0))
                    && !self.will_pave(tile.moved(0, sy))
                {
                    let from = (middle(tile.x), middle(tile.y));
                    let to = (middle(tile.x + sx), middle(tile.y + sy));

                    links.push((from, to));
                }
            }
        }

        let inside = |x: i64, y: i64| {
            ((area.x * TILE..(area.x + area.width) * TILE).contains(&x)
                && (area.y * TILE..(area.y + area.height) * TILE).contains(&y))
                || links
                    .iter()
                    .any(|&(from, to)| distance_to_segment((x as f64, y as f64), from, to) < LINK_REACH)
        };
        let around = Area {
            x: area.x - 1,
            y: area.y - 1,
            width: area.width + 2,
            height: area.height + 3,
        };

        around
            .tiles()
            .flat_map(|tile| self.standing_on(terrain, tile))
            .filter(|plant| {
                inside(plant.x, plant.y)
                    || (plant.kind.is_tree()
                        && CROWN
                            .iter()
                            .any(|dx| HEIGHTS.iter().any(|up| inside(plant.x + dx, plant.y - up))))
            })
            .collect()
    }

    /// Whether laying a surface on a tile would change anything.
    pub fn wants(&self, terrain: &Terrain, surface: Surface, tile: Tile) -> bool {
        let grade = surface.grade();

        if surface.is_road() {
            return self.can_pave(terrain, tile) && self.roads.get(&tile).copied().unwrap_or(0) < grade;
        }

        // Floors also go under standing buildings, to improve them.
        let open = self
            .obstacle_at(tile)
            .is_none_or(|below| below.kind.placement() == civ_content::building::Placement::Foundation);

        terrain.at(tile).level
            && !self.roads.contains_key(&tile)
            && open
            && self.floors.get(&tile).copied().unwrap_or(0) < grade
    }

    /// Whether a planned tile can be worked on now.
    pub fn is_ready(&self, terrain: &Terrain, tile: Tile) -> bool {
        match self.plans.get(&tile) {
            Some(Plan::TakeUp) => true,
            Some(Plan::Lay(surface)) => self
                .obstructions(terrain, Area::one(tile), surface.is_road())
                .is_empty(),
            None => false,
        }
    }

    /// Lays a planned tile, or takes it up. Says whether the ground changed.
    pub(crate) fn complete(&mut self, terrain: &Terrain, tile: Tile) -> bool {
        let Some(plan) = self.plans.remove(&tile) else {
            return false;
        };

        let changed = match plan {
            Plan::TakeUp => self.roads.remove(&tile).is_some() | self.floors.remove(&tile).is_some(),
            Plan::Lay(surface) if self.wants(terrain, surface, tile) => {
                if surface.is_road() {
                    self.floors.remove(&tile);
                    self.roads.insert(tile, surface.grade());
                } else {
                    self.floors.insert(tile, surface.grade());
                }

                self.cleared.insert(tile);

                true
            }
            Plan::Lay(_) => false,
        };

        self.refresh_orders(terrain);

        changed
    }

    /// Gathers up everything that stands in the way, and moves on whatever no longer waits.
    pub(crate) fn refresh_orders(&mut self, terrain: &Terrain) {
        self.forget();

        let mut wanted: Vec<Planting> = Vec::new();
        let blocked: Vec<u32> = self
            .buildings
            .values()
            .filter(|building| building.site.is_some_and(|site| site.blocked))
            .map(|building| building.id)
            .collect();

        for id in blocked {
            let Some(building) = self.buildings.get(&id) else {
                continue;
            };
            let (kind, area) = (building.kind, building.area);
            let remaining = self.obstructions(terrain, area, false);

            if remaining.is_empty() {
                if let Some(site) = self
                    .buildings
                    .get_mut(&id)
                    .and_then(|building| building.site.as_mut())
                {
                    site.blocked = false;
                }

                self.prepare(kind, area);
            } else {
                wanted.extend(remaining);
            }
        }

        for (&tile, plan) in &self.plans {
            if let Plan::Lay(surface) = plan {
                wanted.extend(self.obstructions(terrain, Area::one(tile), surface.is_road()));
            }
        }

        let mut done = Vec::new();

        for &tile in &self.marked {
            let remaining = self.standing_on(terrain, tile);

            if remaining.is_empty() {
                done.push(tile);
            } else {
                wanted.extend(remaining);
            }
        }

        for tile in done {
            self.marked.remove(&tile);
            self.cleared.insert(tile);
        }

        self.orders = wanted
            .iter()
            .map(|plant| {
                (
                    (plant.x, plant.y),
                    Order {
                        tree: plant.kind.is_tree(),
                    },
                )
            })
            .collect();
        self.forget();
    }

    /// Takes away a single plant until a given time, or for good if it stood in the way.
    pub(crate) fn fell(&mut self, terrain: &Terrain, plant: (i64, i64), until: f64) {
        let ordered = self.orders.contains_key(&plant);

        self.felled
            .insert(plant, if ordered { f64::INFINITY } else { until });
        self.forget();

        if ordered {
            self.refresh_orders(terrain);
        }
    }

    /// Lets felled plants grow back.
    pub(crate) fn regrow(&mut self, now: f64) {
        let before = self.felled.len();

        self.felled.retain(|_, until| *until > now);

        if self.felled.len() != before {
            self.forget();
        }
    }
}
