//! The chaos level: what stirs it and what calms it, how it drifts, and what it teaches.

use std::collections::BTreeMap;

use civ_content::{band::Band, building::BuildingKind, job::Job, season::Season};
use civ_core::math::smooth;
use serde::{Deserialize, Serialize};

use crate::{
    Blocked, Sim,
    calendar::DAY_SECONDS,
    districts::{is_scenery, serving},
    grid::Building,
    heat::District,
    pairs,
    rifts::{RiftKind, Rifts},
};

/// The level moves towards its target at this rate a second: about half the way in half a day. What was
/// stirred up or soothed wears off over about a day.
const DRIFT: f64 = 0.69 / (DAY_SECONDS * 0.5);
const FADE: f64 = 0.69 / DAY_SECONDS;
/// How often the forces are added up again, in seconds.
const LOOK_EVERY: f64 = 2.0;
/// How much of the clock to the Grand Chaos passes in a day, calm and wild.
const CLOCK_BASE: f64 = 3.5;
const CLOCK_WILD: f64 = 5.0;
/// What each unit of loose Flux adds to the pressure, each rift held open, and what a held silence takes off.
const LOOSE: f64 = 0.45;
const LEAKING: f64 = 3.0;
const HUSHED: f64 = 9.0;
/// How much each market stall, up to three, adds to what people learn.
const TALK: f64 = 0.15;
/// Food a deed costs.
const DEED_FOOD: f64 = 15.0;

/// A thing done once a day to move the level on purpose.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Deed {
    /// Songs by the fire settle people.
    Gathering,
    /// Things are stirred up, and the Flux that comes off is caught.
    Misrule,
}

impl Deed {
    pub const ALL: [Deed; 2] = [Deed::Gathering, Deed::Misrule];

    pub const fn name(self) -> &'static str {
        match self {
            Deed::Gathering => "Hold a gathering",
            Deed::Misrule => "Night of misrule",
        }
    }

    pub const fn effect(self) -> &'static str {
        match self {
            Deed::Gathering => "15 food: songs by the fire, 12% less chaos",
            Deed::Misrule => "15 food: 16% more chaos, and 3 Flux",
        }
    }
}

/// One thing pushing the level up or holding it down.
#[derive(Debug, Clone, PartialEq)]
pub struct Force {
    pub name: &'static str,
    pub value: f64,
    /// Why it counts.
    pub hint: &'static str,
}

/// What is pushing and what is holding, and where that leaves the level drifting.
#[derive(Debug, Clone, Default)]
pub struct Pressure {
    pub sources: Vec<Force>,
    pub sinks: Vec<Force>,
    pub target: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Chaos {
    /// From 0 to 100.
    pub level: f64,
    /// Where the level is drifting, without what has been stirred.
    pub target: f64,
    push: f64,
    /// How far along the way to the Grand Chaos, from 0 to 100.
    pub clock: f64,
    look_in: f64,
    /// The day each deed was last done, by its place in `Deed::ALL`.
    done: [u32; 2],
    /// Heat left behind by troubles.
    #[serde(with = "pairs")]
    pub(crate) residue: BTreeMap<District, f64>,
    /// Counts down to the next trouble, in whatever the band takes between them.
    pub(crate) next_trouble: f64,
    /// When the next surge breaks, in seconds of play, and whether it has been told of.
    pub(crate) surge_at: Option<f64>,
    pub(crate) surge_told: bool,
    /// What has broken out, and the marks left.
    pub rifts: Rifts,
    /// What work has drawn off since the last step, still to be taken from the level.
    #[serde(skip)]
    pub(crate) eased: f64,
}

impl Default for Chaos {
    fn default() -> Self {
        Self {
            level: 0.0,
            target: 0.0,
            push: 0.0,
            clock: 0.0,
            look_in: 0.0,
            done: [0; 2],
            residue: BTreeMap::new(),
            next_trouble: 1.0,
            surge_at: None,
            surge_told: false,
            rifts: Rifts::default(),
            eased: 0.0,
        }
    }
}

/// Knowledge one person comes upon in a day, by how restless things are.
fn insight(band: Band) -> f64 {
    match band {
        Band::Stagnation | Band::Collapse => 0.0,
        Band::Flow => 0.6,
        Band::Turmoil => 0.25,
    }
}

/// How much each calming building holds chaos down, and how many of a kind still count.
fn calming(kind: BuildingKind) -> Option<(f64, usize)> {
    use BuildingKind as Kind;

    match kind {
        Kind::Campfire => Some((3.0, 2)),
        Kind::Totem => Some((4.0, 2)),
        Kind::Lantern => Some((1.1, 8)),
        Kind::Well => Some((2.0, 3)),
        Kind::Shrine => Some((7.0, 5)),
        Kind::Temple => Some((13.0, 2)),
        Kind::Cairn => Some((6.0, 1)),
        Kind::GreatHall => Some((10.0, 1)),
        _ => None,
    }
}

fn calm_hint(kind: BuildingKind) -> &'static str {
    use BuildingKind as Kind;

    match kind {
        Kind::Campfire => "3 each, up to 2",
        Kind::Totem => "4 each, up to 2",
        Kind::Lantern => "Up to 1.1 each, by how much it reaches; up to 8",
        Kind::Well => "2 each, up to 3",
        Kind::Shrine => "Up to 7 each, by how much it reaches; up to 5",
        Kind::Temple => "Up to 13 each, by how much it reaches; up to 2",
        Kind::Cairn => "6, and only one counts",
        Kind::GreatHall => "10, and only one counts",
        _ => "",
    }
}

impl Sim {
    /// What holds the level down: calming buildings, rifts held silent, and people who keep order.
    fn holding_down(&self) -> Vec<(&'static str, &'static str, f64)> {
        let mut sinks: Vec<(&'static str, &'static str, f64)> = Vec::new();

        for kind in BuildingKind::ALL {
            let Some((each, most)) = calming(kind) else {
                continue;
            };
            // One that serves what is near counts for as much of the settlement as it reaches.
            let worth = if serving(kind).is_some() {
                self.spread_worth(kind, most)
            } else {
                self.grid.strength(kind, most, self.elapsed)
            };

            sinks.push((kind.def().name, calm_hint(kind), worth * each));
        }

        let silent = self
            .anchored()
            .filter(|rift| rift.kind == RiftKind::Silence)
            .count();

        sinks.push((
            "Held silence",
            "Nothing stirs where nothing sounds",
            silent as f64 * HUSHED,
        ));

        sinks.push((
            "The old oak",
            "Something old is keeping watch",
            if self.oak_near() { 14.0 } else { 0.0 },
        ));

        let holding = |job| self.people.iter().filter(|villager| villager.job == job).count() as f64;

        sinks.push(("Wardens", "People keeping order", holding(Job::Warden) * 4.5));
        sinks.push(("Priests", "Counsel and ritual", holding(Job::Priest) * 2.5));

        sinks
    }

    /// Everything pushing the level up or holding it down, as things stand.
    pub fn pressure(&self) -> Pressure {
        let built: Vec<&Building> = self
            .grid
            .buildings
            .values()
            .filter(|building| building.works(self.elapsed))
            .collect();
        let weighty: Vec<&&Building> = built.iter().filter(|b| !is_scenery(b.kind)).collect();
        // A good foundation keeps what stands on it in order.
        let bulk: f64 = weighty
            .iter()
            .map(|building| 1.0 - self.grid.floor_calm(building))
            .sum();
        let mut kinds: Vec<BuildingKind> = weighty.iter().map(|building| building.kind).collect();

        kinds.sort_unstable();
        kinds.dedup();

        let paved: f64 = self
            .grid
            .roads
            .values()
            .map(|&grade| if grade == 3 { 0.5 } else { 1.0 })
            .sum::<f64>()
            + self.grid.floors.len() as f64;
        let stripped = self
            .grid
            .felled
            .values()
            .filter(|&&until| until < f64::MAX)
            .count();
        let people = self.people.len();
        let crowded = people.saturating_sub(self.beds() as usize);
        let cold = self.season() == Season::Winter && self.stock.wood < 1.0;

        let sources = [
            ("The world itself", "There is always some chaos", 5.0),
            ("People", "Every mind adds its own", people as f64),
            ("Buildings", "More to run, more to go wrong", bulk * 0.8),
            (
                "Variety",
                "Each new kind of thing complicates life",
                kinds.len() as f64 * 1.1,
            ),
            ("Roads and paving", "Connections carry trouble", paved * 0.045),
            (
                "Stripped land",
                "Felled woods and broken rock, until they recover",
                stripped as f64 * 0.3,
            ),
            (
                "Hunger",
                "Empty bellies",
                self.hunger.min(1.0) * 24.0 + if self.hunger > 0.08 { 6.0 } else { 0.0 },
            ),
            ("Crowding", "People without a bed", crowded as f64 * 3.0),
            (
                "Loose Flux",
                "Flux with no vessel to keep it hums with chaos",
                self.loose_flux() * LOOSE,
            ),
            (
                "Anchored rifts",
                "Held open, they leak a little",
                self.anchored().count() as f64 * LEAKING,
            ),
            (
                "No firewood in winter",
                "Everyone is cold",
                if cold { 10.0 } else { 0.0 },
            ),
            (
                "Storm",
                "Wild weather",
                if self.sky.is_storm() { 8.0 } else { 0.0 },
            ),
            ("Fires", "Buildings ablaze", self.burning().count() as f64 * 7.0),
            (
                "Marked beasts",
                "Something is wrong with some of the animals",
                self.beasts_near(40.0) as f64 * 0.7,
            ),
            (
                "Outbreaks",
                "Chaos broken loose and not yet contained",
                self.loose().map(|rift| rift.strength * 4.0).sum(),
            ),
        ];
        let sinks = self.holding_down();
        let total: f64 = sources.iter().map(|(_, _, value)| value).sum::<f64>()
            - sinks.iter().map(|(_, _, value)| value).sum::<f64>();
        let shown = |forces: &[(&'static str, &'static str, f64)]| {
            forces
                .iter()
                .filter(|&&(_, _, value)| value > 0.05)
                .map(|&(name, hint, value)| Force { name, value, hint })
                .collect()
        };

        Pressure {
            sources: shown(&sources),
            sinks: shown(&sinks),
            target: total.clamp(0.0, 100.0),
        }
    }

    /// Knowledge the camp comes upon in a day as things stand.
    pub fn insight(&self) -> f64 {
        // A stall helps as much as it reaches of the homes.
        let talk = 1.0 + self.spread_worth(BuildingKind::MarketStall, 3) * TALK;

        self.people.len() as f64 * insight(self.band()) * talk
    }

    /// How much one building of a kind can hold the level down, and how many of them count.
    pub fn calms(kind: BuildingKind) -> Option<(f64, usize)> {
        calming(kind)
    }

    pub fn band(&self) -> Band {
        Band::at(self.chaos.level as f32)
    }

    /// Sets the level where things stand, with no drift: at a founding, and for saves from before chaos.
    pub(crate) fn settle_chaos(&mut self) {
        self.warm_districts();

        let target = self.pressure().target;

        self.chaos.target = target;
        self.chaos.level = target;
    }

    /// Pushes chaos up or down for a while.
    pub(crate) fn stir(&mut self, amount: f64) {
        self.chaos.push += amount;
        self.chaos.level = (self.chaos.level + amount * 0.6).clamp(0.0, 100.0);
    }

    pub(crate) fn brew(&mut self, seconds: f64) {
        let eased = std::mem::take(&mut self.chaos.eased);

        if eased > 0.0 {
            self.stir(-eased);
        }

        self.chaos.look_in -= seconds;

        if self.chaos.look_in <= 0.0 {
            self.chaos.look_in += LOOK_EVERY;
            self.warm_districts();
            self.chaos.target = self.pressure().target;
            self.cool(LOOK_EVERY);
        }

        let days = seconds / DAY_SECONDS;
        let towards = (self.chaos.target + self.chaos.push).clamp(0.0, 100.0);

        self.chaos.push = smooth(self.chaos.push, 0.0, FADE, seconds);
        self.chaos.level = smooth(self.chaos.level, towards, DRIFT, seconds);
        self.stock.knowledge += self.insight() * days;
        self.chaos.clock =
            (self.chaos.clock + (CLOCK_BASE + self.chaos.level / 100.0 * CLOCK_WILD) * days).min(100.0);
        self.burn(seconds);
        self.run_rifts(seconds);
        self.brew_trouble(days);
    }

    pub(crate) fn check_deed(&self, deed: Deed) -> Result<(), Blocked> {
        if self.chaos.done[deed as usize] == crate::calendar::day_number(self.elapsed) {
            Err(Blocked::DoneToday)
        } else if self.stock.food() < DEED_FOOD {
            Err(Blocked::CannotAfford)
        } else {
            Ok(())
        }
    }

    pub(crate) fn do_deed(&mut self, deed: Deed) {
        self.chaos.done[deed as usize] = crate::calendar::day_number(self.elapsed);
        self.stock.lose_food(DEED_FOOD);

        match deed {
            Deed::Gathering => {
                self.stir(-12.0);
                self.tell("Songs by the fire. Everyone breathes easier.".to_owned(), false);
            }
            Deed::Misrule => {
                self.stir(16.0);
                self.stock.flux += 3.0;
                self.tell("A night of misrule. The air hums with Flux.".to_owned(), false);
            }
        }
    }
}
