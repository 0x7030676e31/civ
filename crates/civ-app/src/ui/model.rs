//! What the interface shows of a game. Until the rules are written (milestone 3) the numbers are made up
//! here; then this comes from `civ-sim`, and the interface does not change.

use std::collections::BTreeMap;

use civ_content::{age::Age, job::Job};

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
    pub(crate) day: u32,
    pub(crate) clock: &'static str,
    pub(crate) weather: &'static str,
    pub(crate) season_day: (u32, u32),
    pub(crate) daylight: &'static str,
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
    /// The first morning of a camp.
    pub(crate) fn made_up() -> Self {
        let villager = |name, job, doing| Villager {
            name,
            job,
            level: 1,
            doing,
        };

        Self {
            age: Age::Embers,
            day: 1,
            clock: "07:10",
            weather: "clear",
            season_day: (1, 3),
            daylight: "Sunrise 06:10, sunset 19:50",
            grace_days: 3,
            sky: ("Fair weather", "Everyone is at work"),
            messages: vec![
                "Your people make camp. For 3 days nobody will starve or leave.",
                "These numbers are placeholders until the rules are written.",
            ],
            beds: 9,
            food: 68,
            appetite: 32,
            larder: vec![("Berries", 40), ("Fish", 18), ("Wheat", 10)],
            wood: Held { amount: 50, room: 80 },
            stone: Held { amount: 20, room: 40 },
            knowledge: 0,
            artifacts: 0,
            flux: Held { amount: 0, room: 0 },
            chaos: (27.0, 27.0),
            villagers: vec![
                villager("Yara", Job::Woodcutter, "Felling a tree"),
                villager("Dara", Job::Woodcutter, "Felling a tree"),
                villager("Vera", Job::Stonecutter, "Breaking a boulder"),
                villager("Ilse", Job::Forager, "Picking berries"),
                villager("Wren", Job::Forager, "Picking berries"),
                villager("Ulf", Job::Farmer, "Tending the wheat"),
                villager("Cleo", Job::Fisher, "Fishing"),
                villager("Tamsin", Job::Builder, "Nothing to build"),
            ],
        }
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
            villager.doing = if to == Job::Idle {
                "Strolling about"
            } else {
                "Setting to work"
            };
        }
    }
}
