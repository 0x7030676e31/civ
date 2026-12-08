//! Buildings that serve what is about them: how far each reaches, how much of the settlement that is, and
//! widening them.

use civ_content::{age::Age, building::BuildingKind};

use crate::{
    Blocked, Sim, Tile,
    grid::{Building, Grid, Site},
};

/// What a building does for the places about it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Service {
    /// Holds chaos down.
    Calm,
    /// Sends gatherers farther.
    Reach,
    /// Adds to each load of grain.
    Grain,
    /// Hastens builders.
    Building,
    /// Adds to each load of wood and stone.
    Tools,
    /// Adds to what people learn.
    Trade,
}

/// The most levels a building has, and what each past the first, and feeding with Flux, add to its reach.
pub const LEVELS: u8 = 3;
const PER_LEVEL: f64 = 0.4;
const INFUSED: f64 = 0.3;
/// A calming or trading building serves at least this much of its worth wherever it stands.
const FLOOR: f64 = 0.25;

/// What a kind serves, and how far at its first level, in tiles.
pub const fn serving(kind: BuildingKind) -> Option<(Service, f64)> {
    use BuildingKind as Kind;

    match kind {
        Kind::Lantern => Some((Service::Calm, 14.0)),
        Kind::Shrine => Some((Service::Calm, 12.0)),
        Kind::Temple => Some((Service::Calm, 20.0)),
        Kind::Signpost => Some((Service::Reach, 16.0)),
        Kind::Windmill => Some((Service::Grain, 12.0)),
        Kind::Workshop => Some((Service::Building, 14.0)),
        Kind::Smithy => Some((Service::Tools, 16.0)),
        Kind::MarketStall => Some((Service::Trade, 12.0)),
        _ => None,
    }
}

/// Benches and pots do not count as part of the settlement.
pub(crate) fn is_scenery(kind: BuildingKind) -> bool {
    matches!(kind, BuildingKind::LogSeat | BuildingKind::CookPot)
}

/// The middle of a building, in tiles.
pub fn centre(building: &Building) -> (f64, f64) {
    let area = building.area;

    (
        area.x as f64 + area.width as f64 / 2.0,
        area.y as f64 + area.height as f64 / 2.0,
    )
}

fn apart(a: (f64, f64), b: (f64, f64)) -> f64 {
    libm::hypot(a.0 - b.0, a.1 - b.1)
}

/// How far a building reaches at a level, in tiles.
pub fn reach_at(building: &Building, level: u8) -> Option<f64> {
    let (_, radius) = serving(building.kind)?;
    let fed = if building.infused { INFUSED } else { 0.0 };

    Some(radius * (1.0 + PER_LEVEL * f64::from(level - 1) + fed))
}

/// How far a building reaches now, in tiles.
pub fn reach(building: &Building) -> Option<f64> {
    reach_at(building, building.level())
}

impl Grid {
    /// What the buildings of a kind that reach a tile come to: each counted by what it is worth, the best of
    /// them up to a number.
    pub(crate) fn strength_at(&self, kind: BuildingKind, tile: Tile, most: usize, now: f64) -> f64 {
        let at = (tile.x as f64, tile.y as f64);

        best(
            self.buildings
                .values()
                .filter(|building| building.kind == kind)
                .filter(|building| {
                    reach(building).is_some_and(|radius| apart(centre(building), at) <= radius)
                })
                .map(|building| building.worth(now)),
            most,
        )
    }

    /// What the buildings of a kind come to wherever they stand, the best of them up to a number.
    pub(crate) fn strength(&self, kind: BuildingKind, most: usize, now: f64) -> f64 {
        best(
            self.buildings
                .values()
                .filter(|building| building.kind == kind)
                .map(|building| building.worth(now)),
            most,
        )
    }
}

/// The sum of the largest few.
fn best(worths: impl Iterator<Item = f64>, most: usize) -> f64 {
    let mut worths: Vec<f64> = worths.collect();

    worths.sort_by(|a, b| b.total_cmp(a));
    worths.into_iter().take(most).sum()
}

impl Sim {
    /// How many of those a building could serve are within its reach, and how many there are: fields for a
    /// mill, homes for a stall, people for what serves workers, else buildings.
    pub fn covered(&self, building: &Building) -> Option<(usize, usize)> {
        let (service, _) = serving(building.kind)?;
        let radius = reach(building)?;
        let middle = centre(building);
        let standing = self
            .grid
            .buildings
            .values()
            .filter(|other| other.stands() && other.razing.is_none() && !is_scenery(other.kind));
        let others: Vec<(f64, f64)> = match service {
            Service::Calm => standing.map(centre).collect(),
            Service::Grain => standing
                .filter(|other| other.crop.is_some())
                .map(centre)
                .collect(),
            Service::Trade => standing
                .filter(|other| other.kind.beds() > 0)
                .map(centre)
                .collect(),
            Service::Reach | Service::Building | Service::Tools => self
                .people
                .iter()
                .map(|villager| {
                    let tile = villager.walker.tile();

                    (tile.x as f64, tile.y as f64)
                })
                .collect(),
        };
        let near = others.iter().filter(|&&at| apart(middle, at) <= radius).count();

        Some((near, others.len()))
    }

    /// What the best few of a kind that calms or trades are worth where they stand: each for as much of the
    /// settlement as it reaches.
    pub(crate) fn spread_worth(&self, kind: BuildingKind, most: usize) -> f64 {
        best(
            self.grid
                .buildings
                .values()
                .filter(|building| building.kind == kind && building.works(self.elapsed))
                .map(|building| {
                    let share = self
                        .covered(building)
                        .filter(|&(_, all)| all > 0)
                        .map_or(0.0, |(near, all)| near as f64 / all as f64);

                    building.worth(self.elapsed) * share.max(FLOOR)
                }),
            most,
        )
    }

    /// What making a building reach farther takes: its own price again for each level it already has.
    pub fn widening_cost(building: &Building) -> (u32, u32) {
        let cost = building.kind.def().cost;
        let level = u32::from(building.level());

        (u32::from(cost.wood) * level, u32::from(cost.stone) * level)
    }

    pub(crate) fn check_widen(&self, id: u32) -> Result<(), Blocked> {
        let building = self.grid.buildings.get(&id).ok_or(Blocked::NothingThere)?;
        let level = building.level();

        if serving(building.kind).is_none() {
            return Err(Blocked::NothingThere);
        }

        if level >= LEVELS {
            return Err(Blocked::Widest);
        }

        // Each widening waits for an age: the second level for the second, the third for the third.
        if Age::ALL[usize::from(level)] > self.age {
            return Err(Blocked::NotKnownYet);
        }

        if building.site.is_some() || building.razing.is_some() {
            return Err(Blocked::Busy);
        }

        let (wood, stone) = Self::widening_cost(building);
        let free = self.available();

        if free.0 < wood || free.1 < stone {
            Err(Blocked::CannotAfford)
        } else {
            Ok(())
        }
    }

    /// Orders a building made to reach farther. It stays in use while builders work on it.
    pub(crate) fn widen(&mut self, id: u32) {
        if let Some(building) = self.grid.buildings.get_mut(&id) {
            building.site = Some(Site {
                widening: true,
                ..Site::default()
            });
        }
    }
}
