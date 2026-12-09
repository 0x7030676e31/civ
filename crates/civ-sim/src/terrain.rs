//! The untouched world, tile by tile, worked out on demand and remembered. It depends on nothing but the seed
//! and the founding site, so it is never saved.

use std::{cell::RefCell, collections::BTreeMap, rc::Rc};

use civ_world::{
    TILE,
    generator::{Fields, WorldGen},
    land::{LEVEL_GROUND, is_steep},
    vegetation::{Clearing, Planting, SPOT_HEIGHT, SPOT_WIDTH, planting_at},
    water::water_at,
};

use crate::tiles::Tile;

#[derive(Debug)]
pub struct TileTerrain {
    pub water: bool,
    /// Too steep to walk or pave.
    pub steep: bool,
    /// Flat enough to build on.
    pub level: bool,
    /// Plants whose foot is on this tile, as the world grew them.
    pub plants: Vec<Planting>,
}

/// Corners and middle of a tile, in tiles.
const PROBES: [(f64, f64); 5] = [(0.5, 0.5), (0.2, 0.2), (0.8, 0.2), (0.2, 0.8), (0.8, 0.8)];

#[derive(Debug)]
pub struct Terrain {
    pub world: WorldGen,
    /// Ground that was never overgrown, such as the founding site.
    pub clearings: Vec<Clearing>,
    known: RefCell<BTreeMap<Tile, Rc<TileTerrain>>>,
    /// Whether the middle of a tile is water: all that is wanted to look about for a shore, and cheap to
    /// ask.
    wet_tiles: RefCell<BTreeMap<Tile, bool>>,
}

impl Terrain {
    pub fn new(world: WorldGen) -> Self {
        Self {
            world,
            clearings: Vec::new(),
            known: RefCell::default(),
            wet_tiles: RefCell::default(),
        }
    }

    /// Keeps trees off some ground. Whatever was known of the land is forgotten.
    pub fn clear(&mut self, clearing: Clearing) {
        self.clearings.push(clearing);
        self.known.borrow_mut().clear();
    }

    /// Whether the middle of a tile is water.
    pub fn wet_tile(&self, tile: Tile) -> bool {
        *self.wet_tiles.borrow_mut().entry(tile).or_insert_with(|| {
            self.wet(
                (tile.x * TILE + TILE / 2) as f64,
                (tile.y * TILE + TILE / 2) as f64,
            )
        })
    }

    /// Whether there is water at a spot of the world, in pixels, and not just somewhere on its tile.
    pub fn wet(&self, x: f64, y: f64) -> bool {
        let side = TILE as f64;

        water_at(&self.world.fields(x / side, y / side)).is_some()
    }

    pub fn at(&self, tile: Tile) -> Rc<TileTerrain> {
        if let Some(known) = self.known.borrow().get(&tile) {
            return Rc::clone(known);
        }

        let found = Rc::new(self.survey(tile));

        self.known.borrow_mut().insert(tile, Rc::clone(&found));

        found
    }

    fn fields(&self, tile: Tile, (dx, dy): (f64, f64)) -> Fields {
        self.world.fields(tile.x as f64 + dx, tile.y as f64 + dy)
    }

    fn survey(&self, tile: Tile) -> TileTerrain {
        let water = PROBES
            .iter()
            .any(|&probe| water_at(&self.fields(tile, probe)).is_some());
        let elevation = self.fields(tile, (0.5, 0.5)).elevation;
        let (x, y) = (tile.x as f64 + 0.5, tile.y as f64 + 0.5);

        TileTerrain {
            water,
            steep: !water && is_steep(&self.world, x, y, elevation),
            level: !water && elevation <= LEVEL_GROUND,
            plants: self.plants_on(tile),
        }
    }

    fn plants_on(&self, tile: Tile) -> Vec<Planting> {
        let (left, top) = (tile.x * TILE, tile.y * TILE);
        let mut plants = Vec::new();

        // Spots wander a few pixels from their grid position, hence the extra ring.
        let mut row = top.div_euclid(SPOT_HEIGHT) - 1;

        while row * SPOT_HEIGHT <= top + TILE + 10 {
            let mut column = left.div_euclid(SPOT_WIDTH) - 2;

            while column * SPOT_WIDTH <= left + TILE + 14 {
                let here = planting_at(&self.world, column, row, &self.clearings)
                    .filter(|plant| plant.x.div_euclid(TILE) == tile.x && plant.y.div_euclid(TILE) == tile.y);

                plants.extend(here);
                column += 1;
            }

            row += 1;
        }

        plants
    }
}
