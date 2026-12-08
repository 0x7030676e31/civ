//! The rules. A [`Sim`] holds one run; it is advanced a step at a time and changed only through commands. No
//! graphics, files or clocks: the same seed and commands always give the same village.

pub mod calendar;
mod founding;
pub mod grid;
pub mod path;
pub mod terrain;
pub mod tiles;

use civ_content::{age::Age, building::BuildingKind, facing::Facing, season::Season};
use civ_core::rng::Rng;
use civ_world::{generator::WorldGen, vegetation::Clearing};

pub use crate::tiles::{Area, Tile};
use crate::{
    founding::{find_site, site_clearing},
    grid::{Building, Grid, Site},
    terrain::Terrain,
};

/// Seconds of play that one step advances.
pub const STEP_SECONDS: f64 = 0.05;
/// Fields start this far grown at a founding.
const FIRST_GROWTH: f64 = 0.6;

/// What is in store.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct Stock {
    pub wood: u32,
    pub stone: u32,
    pub berries: u32,
    pub grain: u32,
    pub flux: u32,
}

/// Something the player asks for.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Command {
    /// Marks out a building site.
    Place {
        kind: BuildingKind,
        area: Area,
        facing: Facing,
    },
    /// Calls off an unfinished site, or marks a building to be taken down.
    Remove { id: u32 },
}

/// Why a command cannot be carried out.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Blocked {
    NotKnownYet,
    CannotAfford,
    TooFar,
    AtLimit,
    GroundNotFree,
    /// The campfire is the heart of the camp.
    Hearth,
    NothingThere,
}

impl Blocked {
    /// Said to the player.
    pub const fn reason(self) -> &'static str {
        match self {
            Blocked::NotKnownYet => "Not known yet in this age",
            Blocked::CannotAfford => "Not enough in store",
            Blocked::TooFar => "Too far from anything standing",
            Blocked::AtLimit => "There may be no more of these",
            Blocked::GroundNotFree => "The ground is not level and free",
            Blocked::Hearth => "The campfire cannot be removed",
            Blocked::NothingThere => "There is nothing there",
        }
    }
}

/// One run.
#[derive(Debug)]
pub struct Sim {
    pub seed: String,
    pub terrain: Terrain,
    pub grid: Grid,
    pub stock: Stock,
    pub age: Age,
    /// Where the camp was founded.
    pub site: Tile,
    /// Seconds of play since the founding.
    pub elapsed: f64,
}

/// How far, in tiles, from something already standing a new building may go.
pub fn build_reach(age: Age) -> f64 {
    f64::from(8 + 2 * (age as u32 + 1))
}

impl Sim {
    /// Founds a camp in the world a seed makes.
    pub fn new(seed: &str) -> Self {
        let world = WorldGen::new(seed);
        let mut rng = Rng::new(world.seed() ^ 0x5e77);
        let site = find_site(&world);
        let mut terrain = Terrain::new(world);
        let mut grid = Grid::default();

        terrain.clear(site_clearing(site));
        founding::found(&mut grid, &terrain, site, &mut rng);

        for building in grid.buildings.values_mut() {
            if let Some(growth) = &mut building.crop {
                *growth = FIRST_GROWTH;
            }
        }

        Self {
            seed: seed.to_owned(),
            terrain,
            grid,
            stock: Stock {
                wood: 50,
                stone: 20,
                berries: 30,
                grain: 40,
                flux: 0,
            },
            age: Age::Embers,
            site,
            elapsed: 0.0,
        }
    }

    /// Advances time by one step.
    pub fn step(&mut self) {
        self.elapsed += STEP_SECONDS;
    }

    pub fn season(&self) -> Season {
        calendar::season_at(self.elapsed)
    }

    /// Ground that was never overgrown, for drawing the land as the rules see it.
    pub fn clearings(&self) -> &[Clearing] {
        &self.terrain.clearings
    }

    /// Wood and stone not already promised to building sites.
    pub fn available(&self) -> (u32, u32) {
        let (wood, stone) = self
            .grid
            .buildings
            .values()
            .filter_map(|building| building.site)
            .fold((0, 0), |(wood, stone), site| {
                (wood + u32::from(site.wood), stone + u32::from(site.stone))
            });

        (
            self.stock.wood.saturating_sub(wood),
            self.stock.stone.saturating_sub(stone),
        )
    }

    /// Whether an area lies close enough to what already stands to be built on.
    pub fn in_reach(&self, area: Area) -> bool {
        let reach = build_reach(self.age);
        let mut standing = self
            .grid
            .buildings
            .values()
            .filter(|building| building.site.is_none())
            .peekable();

        // With everything gone, the camp can be begun again where it first stood.
        if standing.peek().is_none() {
            return area.gap(Area::one(self.site)) <= reach;
        }

        standing.any(|other| area.gap(other.area) <= reach)
    }

    fn count(&self, kind: BuildingKind) -> usize {
        self.grid
            .buildings
            .values()
            .filter(|building| building.kind == kind)
            .count()
    }

    /// Beds in the homes that stand, floors included.
    pub fn beds(&self) -> u32 {
        self.grid
            .buildings
            .values()
            .filter(|building| building.site.is_none() && !building.razing && building.kind.beds() > 0)
            .map(|building| {
                let floor = building
                    .area
                    .tiles()
                    .map(|tile| self.grid.floors.get(&tile).copied().unwrap_or(0))
                    .min()
                    .unwrap_or(0);

                // Timber floors sleep one more, stone flags two.
                u32::from(building.kind.beds()) + u32::from(floor.saturating_sub(1))
            })
            .sum()
    }

    /// Whether a command could be carried out now, and if not why.
    pub fn check(&self, command: &Command) -> Result<(), Blocked> {
        match *command {
            Command::Place { kind, area, .. } => {
                let def = kind.def();
                let (wood, stone) = self.available();
                // Whatever a building does not need never stands in its way.
                let short = |need: u16, have: u32| need > 0 && have < u32::from(need);

                if def.age > self.age {
                    Err(Blocked::NotKnownYet)
                } else if short(def.cost.wood, wood)
                    || short(def.cost.stone, stone)
                    || short(def.cost.flux, self.stock.flux)
                {
                    Err(Blocked::CannotAfford)
                } else if !self.in_reach(area) {
                    Err(Blocked::TooFar)
                } else if kind
                    .limit()
                    .is_some_and(|most| self.count(kind) >= usize::from(most))
                {
                    Err(Blocked::AtLimit)
                } else if !self.grid.can_build(&self.terrain, area, kind) {
                    Err(Blocked::GroundNotFree)
                } else {
                    Ok(())
                }
            }
            Command::Remove { id } => match self.grid.buildings.get(&id) {
                None => Err(Blocked::NothingThere),
                Some(building) if building.kind == BuildingKind::Campfire => Err(Blocked::Hearth),
                Some(_) => Ok(()),
            },
        }
    }

    /// Carries out a command, or says why it cannot be.
    pub fn apply(&mut self, command: Command) -> Result<(), Blocked> {
        self.check(&command)?;

        match command {
            Command::Place { kind, area, facing } => {
                let cost = kind.def().cost;
                let site = Site {
                    wood: cost.wood,
                    stone: cost.stone,
                    progress: 0.0,
                    blocked: false,
                };

                self.stock.flux -= u32::from(cost.flux);
                self.grid.build(&self.terrain, kind, area, facing, Some(site));
            }
            Command::Remove { id } => {
                // Work that was never begun is simply called off; what stands is marked for the builders.
                match self.grid.buildings.get_mut(&id) {
                    Some(Building { site: Some(site), .. }) if site.progress == 0.0 => self.grid.remove(id),
                    Some(building) => building.razing = !building.razing,
                    None => {}
                }
            }
        }

        Ok(())
    }
}
