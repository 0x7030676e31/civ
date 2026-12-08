//! The village as things to draw: what lies on the ground, and what stands on it.

use std::collections::BTreeSet;

use civ_content::{building::BuildingKind, facing::Facing};
use civ_sim::{
    Area, Sim, Tile,
    grid::{Building, doorstep},
};
use civ_world::TILE;

use crate::sprites::{PATH_LINK, Placed, Sprite};

/// How far above the foot of its plot a building's picture stands.
const FOOT_RISE: i64 = 2;
/// A site shows its building this faintly when nothing is done, and this much more when all but finished.
const FAINT: f64 = 80.0;
const BUILT_UP: f64 = 150.0;

/// What is drawn flat on the ground, and what stands and can hide what is behind it.
#[derive(Debug, Default)]
pub struct Village {
    pub ground: Vec<Placed>,
    pub standing: Vec<Placed>,
}

/// Where a building on an area stands, in art pixels.
fn spot(area: Area) -> (i64, i64) {
    (
        area.x * TILE + area.width * TILE / 2,
        (area.y + area.height) * TILE - FOOT_RISE,
    )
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

/// The bits of a ground tile's neighbours that are paved: 1 north, 2 east, 4 south, 8 west.
fn joined(sim: &Sim, hearth: &BTreeSet<Tile>, tile: Tile) -> u8 {
    [(0, -1, 1), (1, 0, 2), (0, 1, 4), (-1, 0, 8)]
        .iter()
        .filter(|&&(dx, dy, _)| {
            let next = tile.moved(dx, dy);

            sim.grid.is_paved(next) || hearth.contains(&next)
        })
        .map(|&(_, _, bit)| bit)
        .sum()
}

fn add_building(village: &mut Village, building: &Building) {
    let (x, y) = spot(building.area);
    let mut placed = Placed::new(Sprite::Building(building.kind, building.facing), x, y);
    // Frames start apart, so that fires do not all flicker as one.
    placed.variant = building.id;

    if let Some(site) = building.site {
        let cost = building.kind.def().cost;
        let work = 6.0 + 0.6 * f64::from(cost.wood + cost.stone);
        let alpha = FAINT + BUILT_UP * (site.progress / work).clamp(0.0, 1.0);
        let area = building.area;
        let (left, right) = (area.x * TILE + 1, (area.x + area.width) * TILE - 1);
        let (back, front) = (area.y * TILE + 8, (area.y + area.height) * TILE);

        placed.tint = [255, 255, 255, alpha as u8];

        for (x, y) in [(left, back), (right, back), (left, front), (right, front)] {
            village.standing.push(Placed::new(Sprite::Stake, x, y));
        }
    }

    if building.razing {
        placed.tint = [255, 150, 130, placed.tint[3]];
    }

    // A field is walked over; everything else stands.
    if building.kind == BuildingKind::CropPlot {
        village.ground.push(placed);
    } else {
        village.standing.push(placed);
    }
}

/// Everything built.
pub fn village(sim: &Sim) -> Village {
    let mut village = Village::default();
    let hearth = hearth_ground(sim);
    let tiled = |sprite, tile: Tile| Placed::new(sprite, tile.x * TILE, tile.y * TILE);

    for &tile in sim.grid.floors.keys() {
        village
            .ground
            .push(tiled(Sprite::Floor(joined(sim, &hearth, tile)), tile));
    }

    for &tile in sim.grid.roads.keys().chain(&hearth) {
        village
            .ground
            .push(tiled(Sprite::Path(joined(sim, &hearth, tile)), tile));

        // Where a path goes on only diagonally, earth is laid over the corner.
        for sx in [-1, 1] {
            if sim.grid.roads.contains_key(&tile.moved(sx, 1))
                && !sim.grid.is_paved(tile.moved(sx, 0))
                && !sim.grid.is_paved(tile.moved(0, 1))
            {
                let corner = tile.moved(i64::from(sx > 0), 1);

                village.ground.push(tiled(Sprite::Path(PATH_LINK), corner));
            }
        }
    }

    for building in sim.grid.buildings.values() {
        add_building(&mut village, building);
    }

    village
}

/// A building about to be placed: its picture and the squares it would cover, green if it may go there and
/// red if not, with the doorstep marked.
pub fn ghost(kind: BuildingKind, area: Area, facing: Facing, fits: bool) -> Village {
    let colour: [u8; 3] = if fits { [150, 230, 120] } else { [230, 90, 90] };
    let square = |tile: Tile, tint| {
        let mut square = Placed::new(Sprite::Marker, tile.x * TILE, tile.y * TILE);

        square.tint = tint;

        square
    };
    let mut village = Village {
        ground: area
            .tiles()
            .map(|tile| square(tile, [colour[0], colour[1], colour[2], 200]))
            .collect(),
        standing: Vec::new(),
    };

    if kind.door().is_some() {
        village
            .ground
            .push(square(doorstep(kind, area, facing), [255, 235, 150, 190]));
    }

    let (x, y) = spot(area);
    let mut picture = Placed::new(Sprite::Building(kind, facing), x, y);

    picture.tint = if fits {
        [255, 255, 255, 170]
    } else {
        [255, 140, 140, 150]
    };
    village.standing.push(picture);

    village
}
