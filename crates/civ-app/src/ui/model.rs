//! What the interface shows of a game. The village, time and stock come from the rules; the people, the sky
//! and chaos are still made up, until the rules have them.

use std::collections::BTreeMap;

use civ_content::{age::Age, job::Job, season::Season};
use civ_sim::{
    Sim,
    calendar::{self, DAYS_PER_SEASON},
};

/// What everyone is doing until they can walk.
const WAITING: &str = "Waiting: people do not walk yet";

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
    pub(crate) season_day: (u32, u32),
    pub(crate) grace_days: u32,
    pub(crate) sky: (&'static str, &'static str),
    pub(crate) messages: Vec<&'static str>,
    pub(crate) beds: u32,
    pub(crate) food: u32,
    /// Food eaten in a day.
    pub(crate) appetite: u32,
    pub(crate) larder: Vec<(&'static str, u32)>,
    pub(crate) wood: Held,
    pub(crate) stone: Held,
    pub(crate) knowledge: u32,
    pub(crate) artifacts: u32,
    pub(crate) flux: Held,
    /// The level of chaos and where it is drifting, in percent.
    pub(crate) chaos: (f32, f32),
    pub(crate) villagers: Vec<Villager>,
}

impl Model {
    /// A newly founded camp. What follows from the sim is filled in by [`Model::follow`].
    pub(crate) fn new() -> Self {
        let villager = |name, job| Villager {
            name,
            job,
            level: 1,
            doing: WAITING,
        };

        Self {
            age: Age::Embers,
            season: Season::Spring,
            day: 1,
            clock: String::new(),
            weather: "clear",
            season_day: (1, DAYS_PER_SEASON),
            grace_days: 0,
            sky: ("Fair weather", "The weather comes later"),
            messages: vec![
                "Your people make camp. For 3 days nobody will starve or leave.",
                "Nobody walks or works yet, so building sites wait. People come next.",
            ],
            beds: 0,
            food: 0,
            appetite: 32,
            larder: Vec::new(),
            wood: Held { amount: 0, room: 0 },
            stone: Held { amount: 0, room: 0 },
            knowledge: 0,
            artifacts: 0,
            flux: Held { amount: 0, room: 0 },
            chaos: (27.0, 27.0),
            villagers: vec![
                villager("Yara", Job::Woodcutter),
                villager("Dara", Job::Woodcutter),
                villager("Vera", Job::Stonecutter),
                villager("Ilse", Job::Forager),
                villager("Wren", Job::Forager),
                villager("Ulf", Job::Farmer),
                villager("Cleo", Job::Fisher),
                villager("Tamsin", Job::Builder),
            ],
        }
    }

    /// Takes in what the rules know.
    pub(crate) fn follow(&mut self, sim: &Sim) {
        let hour = calendar::hour(sim.elapsed);
        let minutes = (hour.fract() * 60.0) as u32;
        let (wood, stone) = sim.available();

        self.age = sim.age;
        self.season = sim.season();
        self.day = calendar::day_number(sim.elapsed);
        // The clock moves in tens of minutes.
        self.clock = format!("{:02}:{:02}", hour as u32, minutes / 10 * 10);
        self.season_day.0 = calendar::season_day(sim.elapsed);
        self.grace_days = calendar::grace_days_left(sim.elapsed);
        self.beds = sim.beds();
        // What is not yet promised to a building site.
        self.wood.amount = wood;
        self.stone.amount = stone;
        self.flux.amount = sim.stock.flux;
        self.food = sim.stock.berries + sim.stock.grain;
        self.larder = vec![("Berries", sim.stock.berries), ("Wheat", sim.stock.grain)];
    }

    /// How many hold each job.
    pub(crate) fn jobs(&self) -> BTreeMap<Job, u32> {
        let mut jobs = BTreeMap::new();

        for villager in &self.villagers {
            *jobs.entry(villager.job).or_insert(0) += 1;
        }

        jobs
    }

    /// Moves one person into a job from the unassigned, or out of it to them.
    pub(crate) fn reassign(&mut self, job: Job, into: bool) {
        let (from, to) = if into { (Job::Idle, job) } else { (job, Job::Idle) };

        if let Some(villager) = self.villagers.iter_mut().find(|villager| villager.job == from) {
            villager.job = to;
            villager.doing = if to == Job::Idle { "Unassigned" } else { WAITING };
        }
    }
}
