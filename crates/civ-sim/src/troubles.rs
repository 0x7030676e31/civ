//! What goes wrong by itself while chaos is high enough: sudden troubles, and the surges that bring several
//! blows at once.

use civ_content::band::Band;

use crate::{Sim, Tile, calendar::DAY_SECONDS, fire::flammable, grid::Building};

/// Surges: days from the end of grace to the first, days between them, and how long ahead each is told of.
const FIRST_SURGE: f64 = 1.5;
const SURGE_EVERY: f64 = 2.4;
const WARNING: f64 = 0.4;
/// A surge strikes once, and once more for every this much of the clock. From the second figure on, the worst
/// troubles may come with it.
const SWELL: f64 = 28.0;
const WORST: f64 = 55.0;
/// How many troubles are tried before a turn passes with nothing to strike.
const ATTEMPTS: u32 = 4;
/// How long a quarrel keeps both from work, in seconds.
const SULK: f64 = 90.0;

/// Something that simply happens.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Trouble {
    Fire,
    Blight,
    Rot,
    Accident,
    Quarrel,
    /// The ground opens and takes a stretch of road.
    Crack,
    Inferno,
    /// A wolf gets hold of somebody out of doors.
    Mauling,
}

impl Trouble {
    pub const ALL: [Self; 8] = [
        Self::Fire,
        Self::Blight,
        Self::Rot,
        Self::Accident,
        Self::Quarrel,
        Self::Crack,
        Self::Inferno,
        Self::Mauling,
    ];

    /// How often it is picked, against the others.
    const fn weight(self) -> f64 {
        match self {
            Self::Fire => 3.0,
            Self::Blight | Self::Rot | Self::Accident | Self::Crack | Self::Inferno | Self::Mauling => 2.0,
            Self::Quarrel => 2.5,
        }
    }

    /// The calmest band it comes in.
    const fn from(self) -> Band {
        match self {
            Self::Fire | Self::Blight | Self::Rot | Self::Accident => Band::Flow,
            Self::Quarrel | Self::Crack | Self::Mauling => Band::Turmoil,
            Self::Inferno => Band::Collapse,
        }
    }
}

/// Days between troubles, if anything stirs at all.
const fn trouble_every(band: Band) -> Option<f64> {
    match band {
        Band::Stagnation => None,
        Band::Flow => Some(1.6),
        Band::Turmoil => Some(0.9),
        Band::Collapse => Some(0.45),
    }
}

impl Sim {
    /// Seconds until the surge that has been told of, if one has.
    pub fn surge_in(&self) -> Option<f64> {
        self.chaos
            .surge_at
            .filter(|_| self.chaos.surge_told)
            .map(|at| (at - self.elapsed).max(0.0))
    }

    /// Lets trouble ripen. Nothing happens while the camp is given grace.
    pub(crate) fn brew_trouble(&mut self, days: f64) {
        if self.in_grace() || self.people.is_empty() {
            return;
        }

        self.brew_rifts(days);
        self.surge();

        let Some(every) = trouble_every(self.band()) else {
            return;
        };

        // Trouble comes thicker as the end draws near.
        self.chaos.next_trouble -= days * (1.0 + self.chaos.clock / 100.0) / every;

        if self.chaos.next_trouble <= 0.0 {
            self.chaos.next_trouble = self.rng.range(0.7, 1.35);
            self.trouble(self.band());
        }
    }

    fn surge(&mut self) {
        let at = *self
            .chaos
            .surge_at
            .get_or_insert(self.elapsed + FIRST_SURGE * DAY_SECONDS);

        if !self.chaos.surge_told && self.elapsed >= at - WARNING * DAY_SECONDS {
            self.chaos.surge_told = true;
            self.tell(
                "The air thickens. A surge of chaos is coming: make ready.".to_owned(),
                true,
            );
        }

        if self.elapsed < at {
            return;
        }

        self.chaos.surge_at = Some(self.elapsed + SURGE_EVERY * DAY_SECONDS);
        self.chaos.surge_told = false;
        self.tell("The surge breaks!".to_owned(), true);

        let worst = if self.chaos.clock >= WORST {
            Band::Collapse
        } else {
            Band::Turmoil
        };

        // Every other blow breaks something open.
        for blow in 0..=(self.chaos.clock / SWELL) as u32 {
            if blow.is_multiple_of(2) {
                self.break_something_out();
            } else {
                self.trouble(worst);
            }
        }
    }

    /// Lets one trouble strike, of those that come in a band or a calmer one.
    fn trouble(&mut self, worst: Band) {
        let may: Vec<Trouble> = Trouble::ALL
            .into_iter()
            .filter(|trouble| trouble.from() <= worst)
            .collect();
        let total: f64 = may.iter().map(|trouble| trouble.weight()).sum();

        // A trouble with nothing to strike passes the turn to another.
        for _ in 0..ATTEMPTS {
            let mut roll = self.rng.range(0.0, total);
            let picked = may.iter().copied().find(|trouble| {
                roll -= trouble.weight();

                roll <= 0.0
            });

            if picked.is_some_and(|trouble| self.strike(trouble)) {
                return;
            }
        }
    }

    /// A building of those that will do, favouring heated districts.
    fn pick_building(&mut self, accept: impl Fn(&Building) -> bool) -> Option<u32> {
        let options: Vec<(u32, f64)> = self
            .grid
            .buildings
            .values()
            .filter(|building| accept(building))
            .map(|building| {
                let heat = self.heat.at(Tile::new(building.area.x, building.area.y));

                (building.id, 0.15 + heat.max(0.0))
            })
            .collect();
        let mut roll = self
            .rng
            .range(0.0, options.iter().map(|&(_, weight)| weight).sum());

        options
            .iter()
            .find(|&&(_, weight)| {
                roll -= weight;

                roll <= 0.0
            })
            .or(options.last())
            .map(|&(id, _)| id)
    }

    fn someone(&mut self, among: &[usize]) -> Option<usize> {
        self.rng.pick(among).copied()
    }

    fn outdoors(&self) -> Vec<usize> {
        (0..self.people.len())
            .filter(|&index| self.people[index].indoors.is_none())
            .collect()
    }

    /// Wardens about make it less likely to come to anything.
    fn maul(&mut self) -> bool {
        let out = self.outdoors();
        let wardens = self
            .people
            .iter()
            .filter(|villager| villager.job == civ_content::job::Job::Warden)
            .count();
        let Some(&victim) = self.rng.pick(&out) else {
            return false;
        };

        if !self.wolves() || self.rng.chance(wardens as f64 * 0.3) {
            return false;
        }

        self.injure(victim, "was mauled by a wolf");

        true
    }

    /// Makes a trouble happen, if there is anything for it to strike.
    pub fn strike(&mut self, trouble: Trouble) -> bool {
        match trouble {
            Trouble::Fire => {
                let Some(id) = self.pick_building(flammable) else {
                    return false;
                };

                self.ignite(id);

                true
            }
            Trouble::Blight => self.blight(),
            Trouble::Rot => {
                let lost = self.stock.lose_food(8.0 + self.chaos.level * 0.2) as u32;

                if lost < 3 {
                    return false;
                }

                self.tell(format!("Damp got into the stores: {lost} food has rotted."), true);

                true
            }
            Trouble::Accident => {
                let mut working = self.outdoors();

                working.retain(|&index| self.people[index].is_working());

                let Some(victim) = self.someone(&working) else {
                    return false;
                };

                self.injure(victim, "had an accident at work");

                true
            }
            Trouble::Quarrel => self.quarrel(),
            Trouble::Crack => self.crack(),
            Trouble::Mauling => self.maul(),
            Trouble::Inferno => {
                if !self.strike(Trouble::Fire) {
                    return false;
                }

                self.strike(Trouble::Fire);

                true
            }
        }
    }

    fn blight(&mut self) -> bool {
        let Some(id) = self.pick_building(|building| building.crop.is_some() && building.stands()) else {
            return false;
        };
        let Some(building) = self.grid.buildings.get_mut(&id) else {
            return false;
        };
        let tile = Tile::new(building.area.x, building.area.y);

        match &mut building.crop {
            Some(crop) if crop.loads > 0 || crop.growth >= 0.2 => {
                crop.loads = 0;
                crop.growth = 0.0;
            }
            _ => return false,
        }

        self.scar(tile, 0.3);
        self.tell("Blight has withered a wheat plot.".to_owned(), true);

        true
    }

    fn quarrel(&mut self) -> bool {
        let mut outdoors = self.outdoors();
        let Some(first) = self.someone(&outdoors) else {
            return false;
        };

        outdoors.retain(|&index| index != first);

        let Some(second) = self.someone(&outdoors) else {
            return false;
        };

        for index in [first, second] {
            self.sulk(index, SULK);
        }

        let (a, b) = (self.people[first].name, self.people[second].name);

        self.stir(3.0);
        self.tell(format!("{a} and {b} have quarrelled and will not work."), true);

        true
    }

    fn crack(&mut self) -> bool {
        if self.grid.roads.len() < 6 {
            return false;
        }

        let start = self.rng.int(0, self.grid.roads.len() as i64 - 4) as usize;
        let broken: Vec<Tile> = self.grid.roads.keys().skip(start).take(4).copied().collect();

        for tile in &broken {
            self.grid.roads.remove(tile);
        }

        self.grid.forget();
        self.stir(2.0);
        self.tell(
            format!(
                "The ground cracked open and swallowed {} tiles of road.",
                broken.len()
            ),
            true,
        );

        true
    }
}
