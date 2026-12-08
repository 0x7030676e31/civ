//! Where chaos gathers. Dense building and stripped land warm a district, shrines and lights cool it, and
//! what went wrong there leaves it warm for a while.

use std::collections::BTreeMap;

use civ_content::building::BuildingKind;
use civ_world::TILE;

use crate::{Sim, Tile, calendar::DAY_SECONDS, grid::Building};

/// Side of a district, in tiles.
pub const DISTRICT: i64 = 8;
const BUILT: f64 = 0.045;
const PAVED: f64 = 0.012;
const STRIPPED: f64 = 0.05;
const BURNING: f64 = 0.5;
/// What trouble leaves behind wears off over about a day, and is forgotten below this.
const FADE: f64 = 0.69 / DAY_SECONDS;
const FORGOTTEN: f64 = 0.02;
/// A district this warm is worth a warden's walk.
const WARM: f64 = 0.1;

/// A district: columns and rows of [`DISTRICT`] tiles.
pub type District = (i64, i64);

pub(crate) fn district_of(tile: Tile) -> District {
    (tile.x.div_euclid(DISTRICT), tile.y.div_euclid(DISTRICT))
}

/// How far calm spreads from a soothing building, in districts, and how strongly.
const fn soothing(kind: BuildingKind) -> Option<(f64, i64)> {
    use BuildingKind as Kind;

    match kind {
        Kind::Campfire => Some((0.2, 1)),
        Kind::Totem => Some((0.3, 1)),
        Kind::Cairn => Some((0.5, 2)),
        Kind::GreatHall | Kind::Temple => Some((0.7, 2)),
        Kind::Lantern | Kind::Well => Some((0.12, 0)),
        Kind::Shrine => Some((0.55, 1)),
        _ => None,
    }
}

/// How warm each district is, from -1 (soothed) to 1 (seething). Worked out from the village, so it is not
/// saved.
#[derive(Debug, Default)]
pub struct Heat(BTreeMap<District, f64>);

impl Heat {
    pub fn at(&self, tile: Tile) -> f64 {
        self.0.get(&district_of(tile)).copied().unwrap_or(0.0)
    }

    /// Every district with something in it.
    pub fn districts(&self) -> impl Iterator<Item = (District, f64)> + '_ {
        self.0.iter().map(|(&district, &heat)| (district, heat))
    }

    /// The district seething most, if any is warm at all.
    pub fn hottest(&self) -> Option<District> {
        self.0
            .iter()
            .filter(|&(_, &heat)| heat > WARM)
            .max_by(|a, b| a.1.total_cmp(b.1))
            .map(|(&district, _)| district)
    }
}

fn corner(building: &Building) -> Tile {
    Tile::new(building.area.x, building.area.y)
}

impl Sim {
    /// Adds up the heat of every district again.
    pub(crate) fn warm_districts(&mut self) {
        let mut cells: BTreeMap<District, f64> = BTreeMap::new();
        let mut add = |district: District, amount: f64| *cells.entry(district).or_insert(0.0) += amount;
        let grid = &self.grid;

        for building in grid.buildings.values() {
            let size = (building.area.width * building.area.height) as f64;
            let fire = if building.fire.is_some() { BURNING } else { 0.0 };

            add(
                district_of(corner(building)),
                size * BUILT * (1.0 - grid.floor_calm(building)) + fire,
            );
        }

        for (&tile, &grade) in &grid.roads {
            let share = if grade == 3 { 0.5 } else { 1.0 };

            add(district_of(tile), PAVED * share);
        }

        for &tile in grid.floors.keys() {
            add(district_of(tile), PAVED);
        }

        for (&(x, y), _) in grid.felled.iter().filter(|&(_, &until)| until < f64::MAX) {
            add(
                district_of(Tile::new(x.div_euclid(TILE), y.div_euclid(TILE))),
                STRIPPED,
            );
        }

        for rift in self.loose() {
            add(district_of(rift.tile), 0.3 + rift.strength * 0.6);
        }

        for (&district, &amount) in &self.chaos.residue {
            add(district, amount);
        }

        for building in grid.buildings.values() {
            let in_use = building.site.is_none() && building.razing.is_none();
            let Some((strength, reach)) = soothing(building.kind).filter(|_| in_use) else {
                continue;
            };
            let (column, row) = district_of(corner(building));

            for dy in -reach..=reach {
                for dx in -reach..=reach {
                    add(
                        (column + dx, row + dy),
                        -strength / (1 + dx.abs() + dy.abs()) as f64,
                    );
                }
            }
        }

        for heat in cells.values_mut() {
            *heat = heat.clamp(-1.0, 1.0);
        }

        self.heat = Heat(cells);
    }

    /// Leaves heat behind where something went wrong, or takes some away.
    pub(crate) fn scar(&mut self, tile: Tile, amount: f64) {
        *self.chaos.residue.entry(district_of(tile)).or_insert(0.0) += amount;
    }

    /// Lets what trouble left behind wear off.
    pub(crate) fn cool(&mut self, seconds: f64) {
        let kept = libm::exp(-FADE * seconds);

        self.chaos.residue.retain(|_, amount| {
            *amount *= kept;

            amount.abs() >= FORGOTTEN
        });
    }
}
