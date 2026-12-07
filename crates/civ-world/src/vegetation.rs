//! What grows where. Plants stand on a staggered grid of spots, each decided on its own, so that
//! neighbouring chunks agree about them.

use civ_content::{
    biome::{Biome, BiomeDef},
    plant::{PLANT_VARIANTS, PlantKind},
};
use civ_core::{
    js,
    math::smoothstep,
    rng::{hash01, hash3},
};

use crate::{
    TILE,
    generator::{Fields, WorldGen, classify},
    land::{ROCK_LINE, is_steep},
    water::water_at,
};

/// Distance between planting spots, in pixels.
pub const SPOT_WIDTH: i64 = 13;
pub const SPOT_HEIGHT: i64 = 10;

/// An ellipse kept free of trees, such as the ground about a camp. In pixels.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Clearing {
    pub x: f64,
    pub y: f64,
    pub radius_x: f64,
    pub radius_y: f64,
}

impl Clearing {
    /// How far out a point lies: 0 at the middle, 1 on the edge.
    pub(crate) fn distance(&self, x: f64, y: f64) -> f64 {
        libm::hypot((x - self.x) / self.radius_x, (y - self.y) / self.radius_y)
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Planting {
    pub kind: PlantKind,
    pub variant: u32,
    /// Where its foot stands, in pixels.
    pub x: i64,
    pub y: i64,
    /// Height of the ground there.
    pub elevation: f64,
}

fn is_woodland(biome: Biome) -> bool {
    matches!(biome, Biome::Forest | Biome::Taiga | Biome::Jungle)
}

/// How thickly trees close in at a spot, from 0 (a clearing) to 1 (deep woods).
fn canopy_cover(biome: Biome, def: &BiomeDef, grove: f64) -> f64 {
    if is_woodland(biome) {
        smoothstep(-0.34, -0.08, grove)
    } else if def.grove_tree.is_some() {
        smoothstep(0.24, 0.42, grove)
    } else {
        0.0
    }
}

fn choose_plant(biome: Biome, grove: f64, roll: f64) -> Option<PlantKind> {
    let def = biome.def();
    let cover = canopy_cover(biome, &def, grove);
    let woodland = is_woodland(biome);
    let mut threshold = 0.0;

    if let Some(tree) = def.grove_tree {
        if roll < cover * 0.7 {
            return Some(tree);
        }

        threshold = cover * 0.7;
    }

    for &(kind, chance) in def.plants {
        // Inside woodland the canopy thins towards the clearings.
        threshold += if woodland && kind.is_tree() {
            chance * cover
        } else {
            chance
        };

        if roll < threshold {
            return Some(kind);
        }
    }

    (woodland && roll > 0.8).then_some(if roll > 0.9 {
        PlantKind::Tuft
    } else {
        PlantKind::Flowers
    })
}

/// Whether the whole base of a plant stands on dry ground, not just its middle.
fn stands_dry(world: &WorldGen, x: i64, y: i64, reach: i64) -> bool {
    [(-reach, 0), (reach, 0), (0, 4), (0, -4)]
        .iter()
        .all(|&(dx, dy)| {
            let fields = world.fields((x + dx) as f64 / TILE as f64, (y + dy) as f64 / TILE as f64);

            water_at(&fields).is_none()
        })
}

/// What grows at one planting spot.
pub fn planting_at(world: &WorldGen, column: i64, row: i64, clearings: &[Clearing]) -> Option<Planting> {
    let seed = world.seed();
    let salt = |value: u32| js::salted(seed, value);
    let stagger = if row % 2 == 0 {
        0.0
    } else {
        SPOT_WIDTH as f64 / 2.0
    };
    let x = js::round((column * SPOT_WIDTH) as f64 + stagger + (hash01(column, row, salt(101)) - 0.5) * 10.0)
        as i64;
    let y = js::round((row * SPOT_HEIGHT) as f64 + (hash01(column, row, salt(202)) - 0.5) * 9.0) as i64;
    let (tile_x, tile_y) = (x as f64 / TILE as f64, y as f64 / TILE as f64);
    let fields: Fields = world.fields(tile_x, tile_y);
    let biome = classify(&fields);

    if biome.def().water || fields.elevation > ROCK_LINE {
        return None;
    }

    let kind = choose_plant(biome, fields.grove, hash01(column, row, salt(303)))?;

    let kept_clear = clearings.iter().any(|clearing| {
        let ragged = 1.0 + (hash01(column, row, salt(404)) - 0.5) * 0.3;
        let distance = clearing.distance(x as f64, y as f64);

        distance < ragged && (kind.is_tree() || distance < 0.8)
    });

    if kept_clear
        || !stands_dry(world, x, y, if kind.is_tree() { 7 } else { 9 })
        || is_steep(world, tile_x, tile_y, fields.elevation)
    {
        return None;
    }

    Some(Planting {
        kind,
        variant: hash3(column, row, salt(505)) % PLANT_VARIANTS,
        x,
        y,
        elevation: fields.elevation,
    })
}
