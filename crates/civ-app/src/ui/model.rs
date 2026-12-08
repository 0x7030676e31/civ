//! What the interface shows of a game, taken from the rules.

use std::collections::BTreeMap;

use civ_content::{age::Age, job::Job, season::Season};
use civ_sim::{
    Blocked, Command, Good, Sim,
    calendar::{self, DAYS_PER_SEASON},
    chaos::Deed,
    sky,
};

#[derive(Debug, Clone)]
pub(crate) struct Villager {
    pub(crate) name: &'static str,
    pub(crate) job: Job,
    pub(crate) level: u8,
    pub(crate) doing: &'static str,
}

/// An amount held, and how much there is room for.
#[derive(Debug, Clone, Copy)]
pub(crate) struct Held {
    pub(crate) amount: u32,
    pub(crate) room: u32,
}

#[derive(Debug, Clone)]
pub(crate) struct Model {
    pub(crate) age: Age,
    pub(crate) season: Season,
    pub(crate) day: u32,
    pub(crate) clock: String,
    pub(crate) weather: &'static str,
    pub(crate) daylight: String,
    pub(crate) season_day: (u32, u32),
    pub(crate) grace_days: u32,
    /// Minutes and seconds to the surge that has been told of.
    pub(crate) surge: Option<String>,
    pub(crate) sky: (&'static str, &'static str),
    /// News, newest last, and whether each is bad.
    pub(crate) messages: Vec<(String, bool)>,
    pub(crate) beds: u32,
    /// What the food in store is worth.
    pub(crate) food: u32,
    /// Food eaten in a day.
    pub(crate) appetite: u32,
    pub(crate) larder: Vec<(&'static str, Held)>,
    pub(crate) wood: Held,
    pub(crate) stone: Held,
    pub(crate) knowledge: u32,
    pub(crate) artifacts: u32,
    pub(crate) flux: Held,
    /// The level of chaos and where it is drifting, in percent.
    pub(crate) chaos: (f32, f32),
    /// What pushes it up and what holds it down.
    pub(crate) sources: Vec<(&'static str, f64)>,
    pub(crate) sinks: Vec<(&'static str, f64)>,
    /// How far towards the Grand Chaos, in percent.
    pub(crate) doom: f32,
    /// Why each deed cannot be done now, if it cannot.
    pub(crate) deeds: [Option<&'static str>; 2],
    pub(crate) villagers: Vec<Villager>,
}

impl Model {
    /// A newly founded camp. What follows from the sim is filled in by [`Model::follow`].
    pub(crate) fn new() -> Self {
        Self {
            age: Age::Embers,
            season: Season::Spring,
            day: 1,
            clock: String::new(),
            weather: "clear",
            daylight: String::new(),
            season_day: (1, DAYS_PER_SEASON),
            grace_days: 0,
            surge: None,
            sky: ("", ""),
            messages: Vec::new(),
            beds: 0,
            food: 0,
            appetite: 32,
            larder: Vec::new(),
            wood: Held { amount: 0, room: 0 },
            stone: Held { amount: 0, room: 0 },
            knowledge: 0,
            artifacts: 0,
            flux: Held { amount: 0, room: 0 },
            chaos: (0.0, 0.0),
            sources: Vec::new(),
            sinks: Vec::new(),
            doom: 0.0,
            deeds: [None, None],
            villagers: Vec::new(),
        }
    }

    /// Takes in what the rules know.
    pub(crate) fn follow(&mut self, sim: &Sim) {
        let hour = calendar::hour(sim.elapsed);
        let minutes = (hour.fract() * 60.0) as u32;
        let (wood, stone) = sim.available();

        self.age = sim.age;
        self.season = sim.season();
        self.weather = sim.sky.weather.name();
        self.sky = sim.sky.title(sim.is_night());

        let (rise, set) = sky::sun(sim.season());
        let clock = |hour: f64| format!("{:02}:{:02}", hour as u32, (hour.fract() * 60.0) as u32);

        self.daylight = format!("Sunrise {}, sunset {}", clock(rise), clock(set));
        self.day = calendar::day_number(sim.elapsed);
        // The clock moves in tens of minutes.
        self.clock = format!("{:02}:{:02}", hour as u32, minutes / 10 * 10);
        self.season_day.0 = calendar::season_day(sim.elapsed);
        self.grace_days = calendar::grace_days_left(sim.elapsed);
        self.surge = sim
            .surge_in()
            .map(|left| format!("{}:{:02}", left as u32 / 60, left as u32 % 60));
        self.beds = sim.beds();
        // What is not yet promised to a building site.
        self.wood = Held {
            amount: wood,
            room: sim.room(Good::Wood) as u32,
        };
        self.stone = Held {
            amount: stone,
            room: sim.room(Good::Stone) as u32,
        };
        self.flux.amount = sim.stock.flux as u32;
        self.food = sim.stock.food() as u32;
        self.appetite = sim.appetite().round() as u32;
        self.larder = Good::FOODS
            .into_iter()
            .map(|good| {
                let held = Held {
                    amount: sim.stock.whole(good),
                    room: sim.room(good) as u32,
                };

                (good.name(), held)
            })
            .collect();
        let pressure = sim.pressure();
        let listed = |forces: Vec<civ_sim::chaos::Force>| {
            forces
                .into_iter()
                .map(|force| (force.name, force.value))
                .collect()
        };

        self.chaos = (sim.chaos.level as f32, pressure.target as f32);
        self.sources = listed(pressure.sources);
        self.sinks = listed(pressure.sinks);
        self.doom = sim.chaos.clock as f32;
        self.deeds = Deed::ALL.map(|deed| sim.check(&Command::Deed(deed)).err().map(Blocked::reason));
        self.knowledge = sim.stock.knowledge as u32;
        self.messages = sim
            .news
            .iter()
            .map(|news| (news.text.clone(), news.bad))
            .collect();
        self.villagers = sim
            .people
            .iter()
            .map(|villager| Villager {
                name: villager.name,
                job: villager.job,
                level: 1,
                doing: villager.activity,
            })
            .collect();
    }

    /// How many hold each job.
    pub(crate) fn jobs(&self) -> BTreeMap<Job, u32> {
        let mut jobs = BTreeMap::new();

        for villager in &self.villagers {
            *jobs.entry(villager.job).or_insert(0) += 1;
        }

        jobs
    }
}
