//! The villagers: who they are, and the round of choosing something to do, going there and doing it.

use civ_content::job::Job;
use civ_core::rng::Rng;

use crate::{
    levels,
    rifts::RiftKind,
    tiles::Tile,
    walker::{Walker, middle_of},
    work::{self, Context, Goal, Load, Progress, Task, Work},
};

/// The founders' trades.
/// How long an explorer gets no nearer before the goal is given up.
const PATIENCE: f64 = 60.0;
const FOUNDERS: [Job; 8] = [
    Job::Woodcutter,
    Job::Woodcutter,
    Job::Forager,
    Job::Forager,
    Job::Farmer,
    Job::Fisher,
    Job::Builder,
    Job::Stonecutter,
];

const NAMES: [&str; 36] = [
    "Aldo", "Brida", "Cai", "Edda", "Garrit", "Ilse", "Kerr", "Linnet", "Odo", "Sela", "Torin", "Ysolde",
    "Ada", "Bram", "Cleo", "Dara", "Edric", "Fenn", "Greta", "Hale", "Iris", "Joren", "Kaia", "Lior", "Mara",
    "Nils", "Orla", "Perrin", "Quin", "Rhea", "Soren", "Tamsin", "Ulf", "Vera", "Wren", "Yara",
];

/// Words of the game's own, which a save does not carry. (An alias, so that nothing tries to borrow them out
/// of the text of a save.)
pub type Text = &'static str;

/// What somebody is said to be doing when a save is opened.
pub(crate) fn resumed() -> Text {
    "Getting back to work"
}

fn known_name<'de, D: serde::Deserializer<'de>>(deserializer: D) -> Result<Text, D::Error> {
    let name = <String as serde::Deserialize>::deserialize(deserializer)?;

    Ok(NAMES
        .into_iter()
        .find(|&known| known == name)
        .unwrap_or("Stranger"))
}

/// The search budget for a walk to work, and for a stroll.
const FAR: usize = 7000;
const NEAR: usize = 600;
/// And for the way to a rift.
const ROUND: usize = 9000;

#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct Villager {
    pub id: u32,
    #[serde(deserialize_with = "known_name")]
    pub name: Text,
    pub job: Job,
    pub walker: Walker,
    pub load: Option<Load>,
    pub task: Option<Task>,
    /// Seconds left of the work at the destination; none while still on the way.
    remaining: Option<f64>,
    pause: f64,
    /// Ways not found in a row, and goals lost since the last rescue.
    failures: u32,
    lost: u32,
    /// Seconds spent working at the present trade.
    pub experience: f64,
    /// Seconds left of showing that they have just risen a level.
    #[serde(default)]
    pub risen: f64,
    /// What they are up to, in words.
    #[serde(skip, default = "resumed")]
    pub activity: Text,
    /// The building they are asleep or sheltering in, out of sight.
    pub indoors: Option<u32>,
    /// Seconds of rest still needed to get over an injury.
    pub hurt: f64,
    /// Seconds for which they will not work, after a quarrel.
    #[serde(default)]
    pub sulking: f64,
    /// The rift they have been sent to contain.
    #[serde(default)]
    pub mission: Option<u32>,
    /// The beast whose lights they are following.
    #[serde(default)]
    pub lured: Option<u32>,
    /// What an explorer is making for, the nearest they have got to it, and for how long no nearer.
    #[serde(default)]
    pub heading: Option<Tile>,
    #[serde(default)]
    closest: f64,
    #[serde(default)]
    adrift: f64,
}

/// The eight who found a camp.
pub(crate) fn founders(site: Tile, rng: &mut Rng) -> Vec<Villager> {
    let mut names = NAMES.to_vec();

    FOUNDERS
        .into_iter()
        .enumerate()
        .map(|(index, job)| {
            let name = names.remove(rng.int(0, names.len() as i64 - 1) as usize);
            let start = site.moved(index as i64 % 6 - 3, 2 + index as i64 / 6);

            Villager {
                id: index as u32 + 1,
                name,
                job,
                walker: Walker::new(start, rng.range(22.0, 29.0)),
                load: None,
                task: None,
                remaining: None,
                pause: rng.range(0.0, 2.0),
                failures: 0,
                lost: 0,
                experience: 0.0,
                risen: 0.0,
                activity: "Looking around",
                indoors: None,
                hurt: 0.0,
                sulking: 0.0,
                mission: None,
                lured: None,
                heading: None,
                closest: 0.0,
                adrift: 0.0,
            }
        })
        .collect()
}

/// Somebody come to join the camp, with a name nobody here has, waiting to be given work.
pub(crate) fn newcomer(id: u32, here: &[Villager], site: Tile, rng: &mut Rng) -> Villager {
    let free: Vec<&'static str> = NAMES
        .into_iter()
        .filter(|&name| here.iter().all(|villager| villager.name != name))
        .collect();

    Villager {
        id,
        name: rng.pick(&free).copied().unwrap_or("Stranger"),
        job: Job::Idle,
        walker: Walker::new(site.moved(0, 6), rng.range(22.0, 29.0)),
        load: None,
        task: None,
        remaining: None,
        pause: rng.range(0.0, 2.0),
        failures: 0,
        lost: 0,
        experience: 0.0,
        risen: 0.0,
        activity: "Looking around",
        indoors: None,
        hurt: 0.0,
        sulking: 0.0,
        mission: None,
        lured: None,
        heading: None,
        closest: 0.0,
        adrift: 0.0,
    }
}

impl Villager {
    /// Whether they are at their work just now, tool in hand.
    /// Their level in the present trade, held back by what the age allows.
    pub fn level(&self, cap: u8) -> u8 {
        levels::level_of(self.experience, cap)
    }

    pub fn is_working(&self) -> bool {
        let containing = self.mission.is_some() && !self.walker.is_moving();

        containing || self.remaining.is_some() && self.task.is_some_and(|task| task.busy)
    }

    /// Abandons the present task, releasing whatever it had reserved.
    pub(crate) fn drop_task(&mut self, context: &mut Context<'_>) {
        if let Some(claim) = self.task.and_then(|task| task.work.claim()) {
            context.claims.remove(&claim);
        }

        self.task = None;
        self.remaining = None;
        self.walker.stop();
    }

    pub(crate) fn assign(&mut self, job: Job, context: &mut Context<'_>) {
        if job != self.job {
            self.job = job;
            // A new trade is begun from the start.
            self.experience = 0.0;
            self.drop_task(context);
            self.pause = 0.3;
        }
    }

    pub(crate) fn update(&mut self, context: &mut Context<'_>, seconds: f64) {
        self.risen = (self.risen - seconds).max(0.0);

        self.hurt = (self.hurt - seconds).max(0.0);

        if self.respond(context, seconds) {
            return;
        }

        if self.tend(context, seconds) {
            return;
        }

        if self.trail(context, seconds) {
            return;
        }

        if self.sulking > 0.0 {
            self.sulking -= seconds;

            return;
        }

        // The flux-weaver and the explorer keep other hours.
        let asleep = context.night && !matches!(self.job, Job::FluxWeaver | Job::Explorer);

        if self.hurt > 0.0 || asleep || context.sky.is_storm() {
            self.take_cover(context, seconds);

            return;
        }

        if self.indoors.take().is_some() {
            // People do not all step out of their doors in the same instant.
            self.pause = context.rng.range(0.0, 6.0);
        }

        if self.job == Job::Explorer && self.load.is_none() && self.task.is_none() {
            self.explore(context, seconds);

            return;
        }

        let here = self.walker.tile();
        // Chaos underfoot drags at those who were not sent to face it.
        let troubled = context
            .rifts
            .iter()
            .find(|rift| rift.is_loose() && rift.covers(here))
            .map(|rift| rift.kind);
        let drag = match troubled {
            Some(RiftKind::TimePocket) => 0.5,
            Some(_) => 0.7,
            None => 1.0,
        };

        self.walker.footing = context.footing(here) * drag;
        self.walker.update(context.grid, context.terrain, seconds);

        if self.task.is_some() {
            // Voices and doubles make it hard to keep one's mind on a task.
            let muddled = matches!(
                troubled,
                Some(RiftKind::Whispers | RiftKind::TimePocket | RiftKind::Echo)
            );

            self.carry_out(context, if muddled { seconds * 0.5 } else { seconds });
        } else if !self.walker.is_moving() {
            self.pause -= seconds;

            if self.pause <= 0.0 {
                self.choose(context);
            }
        }
    }

    /// Drops everything and wanders off after the lights of a beast.
    pub(crate) fn follow_lights(&mut self, context: &mut Context<'_>, beast: u32) {
        self.drop_task(context);
        self.lured = Some(beast);
        self.sulking = 0.0;
        self.indoors = None;
        self.pause = 0.0;
        self.activity = "Following the lights";
    }

    pub(crate) fn come_to(&mut self) {
        self.lured = None;
        self.walker.stop();
        self.pause = 0.5;
        self.activity = "Coming to their senses";
    }

    /// Trails after the lights they have taken to.
    fn trail(&mut self, context: &mut Context<'_>, seconds: f64) -> bool {
        let Some(id) = self.lured else {
            return false;
        };
        let Some(there) = context
            .animals
            .iter()
            .find(|animal| animal.id == id)
            .map(|animal| animal.walker.tile())
        else {
            return false;
        };
        let here = self.walker.tile();

        if !self.walker.is_moving() && (there.x - here.x).abs().max((there.y - here.y).abs()) > 2 {
            self.walker.go_to(context.grid, context.terrain, there, ROUND);
        }

        self.walker.footing = context.footing(here);
        self.walker.update(context.grid, context.terrain, seconds);

        true
    }

    /// Makes for the edge of what is known, a leg at a time.
    fn explore(&mut self, context: &mut Context<'_>, seconds: f64) {
        let here = self.walker.tile();

        self.walker.footing = context.footing(here);
        self.pause -= seconds;

        if self.heading.is_none() && self.pause <= 0.0 {
            self.heading = context.unknown_for(here);
            self.closest = f64::INFINITY;
            self.failures = 0;
        }

        let Some(goal) = self.heading else {
            self.activity = "Has seen all there is to see";
            self.walker.update(context.grid, context.terrain, seconds);

            if self.pause <= 0.0 {
                self.pause = 10.0;
            }

            return;
        };

        self.activity = "Exploring";
        self.experience += seconds;

        let away = libm::hypot((goal.x - here.x) as f64, (goal.y - here.y) as f64);

        if away < self.closest - 2.0 {
            self.closest = away;
            self.adrift = 0.0;
        } else {
            self.adrift += seconds;
        }

        if self.pause <= 0.0 || self.walker.is_moving() {
            match context.journey(&mut self.walker, goal, self.failures) {
                Progress::Arrived => self.heading = None,
                _ if context.frontier.knows(goal) => self.heading = None,
                _ if self.adrift > PATIENCE => {
                    context.give_up(goal);
                    self.heading = None;
                }
                Progress::Lost => {
                    self.pause = 1.5;
                    self.failures += 1;

                    if self.failures > 4 {
                        context.give_up(goal);
                        self.heading = None;
                    }
                }
                Progress::Going => {}
            }
        }

        self.walker.update(context.grid, context.terrain, seconds);
    }

    pub(crate) fn sulk(&mut self, context: &mut Context<'_>, seconds: f64) {
        self.drop_task(context);
        self.sulking = seconds;
        self.activity = "Sulking after a quarrel";
    }

    pub(crate) fn send(&mut self, context: &mut Context<'_>, rift: u32) {
        self.drop_task(context);
        self.mission = Some(rift);
        self.indoors = None;
        self.sulking = 0.0;
        self.pause = 0.0;
    }

    pub(crate) fn recall(&mut self) {
        self.mission = None;
        self.walker.stop();
        self.pause = 0.5;
    }

    /// Goes to the rift they were sent to and works at its edge.
    fn tend(&mut self, context: &mut Context<'_>, seconds: f64) -> bool {
        let Some(id) = self.mission else {
            return false;
        };
        let Some(rift) = context
            .rifts
            .iter()
            .find(|rift| rift.id == id && !rift.anchored && self.hurt <= 0.0)
        else {
            self.recall();

            return false;
        };
        let (heart, here) = (rift.tile, self.walker.tile());

        self.walker.footing = context.footing(here);

        if rift.away(here) <= 2.5 && !self.walker.is_moving() {
            let (x, y) = middle_of(heart);

            self.walker.look_at(x, y);
            self.activity = "Containing the chaos";

            return true;
        }

        self.activity = "Heading to the rift";

        if !self.walker.is_moving() {
            self.pause -= seconds;

            if self.pause <= 0.0 {
                // Each takes their own side of it.
                let side = f64::from(self.id) * 2.4;
                let spot = heart.moved(
                    libm::floor(libm::cos(side) * 1.6 + 0.5) as i64,
                    libm::floor(libm::sin(side) * 1.6 + 0.5) as i64,
                );

                if !self.walker.go_to(context.grid, context.terrain, spot, ROUND) {
                    self.walker.go_to(context.grid, context.terrain, heart, ROUND);
                    self.pause = 2.0;
                }
            }
        }

        self.walker.update(context.grid, context.terrain, seconds);

        true
    }

    /// Drops everything to fight the nearest fire, if there is one and this is their business.
    fn respond(&mut self, context: &mut Context<'_>, seconds: f64) -> bool {
        let fighting = self.task.and_then(|task| match task.work {
            Work::Douse(id) => Some(id),
            _ => None,
        });
        let willing = matches!(self.job, Job::Warden | Job::Idle | Job::Builder)
            && self.hurt <= 0.0
            && self.load.is_none();
        let fire = willing
            .then(|| context.nearest_fire(self.walker.tile()))
            .flatten();
        let Some(id) = fire else {
            if fighting.is_some() {
                self.drop_task(context);
                self.pause = 0.5;
            }

            return false;
        };

        // Nobody sleeps through a fire.
        self.indoors = None;
        self.sulking = 0.0;
        self.walker.footing = context.footing(self.walker.tile());

        if fighting != Some(id) {
            self.drop_task(context);
            self.pause -= seconds;

            if self.pause > 0.0 {
                return true;
            }

            let Some(task) = context.douse(id, self.walker.tile()) else {
                return false;
            };

            if self.walker.tile() != task.stand
                && !self.walker.go_to(context.grid, context.terrain, task.stand, FAR)
            {
                self.activity = "Cannot find a way to the fire";
                self.pause = 3.0;

                return true;
            }

            self.task = Some(task);
        }

        self.walker.update(context.grid, context.terrain, seconds);
        self.activity = if self.walker.is_moving() {
            "Running to the fire"
        } else {
            "Fighting the fire"
        };
        self.carry_out(context, seconds);

        true
    }

    fn choose(&mut self, context: &mut Context<'_>) {
        let decision = match self.load {
            Some(load) => Ok(work::deliver(context, self, load)),
            None => work::decide(context, self),
        };
        let task = match decision {
            Ok(task) => task,
            Err(reason) => {
                self.activity = reason;
                self.pause = context.rng.range(3.0, 7.0);
                self.stroll(context);

                return;
            }
        };
        let there = self.walker.tile() == task.stand;

        if !there && !self.walker.go_to(context.grid, context.terrain, task.stand, FAR) {
            // A target that could not be reached is left alone for a while.
            if let Some(claim) = task.work.claim() {
                context.shun(claim);
            }

            self.activity = "Cannot find a way there";
            // Each failure in a row is waited out for longer: looking for a way that is not there is costly.
            self.failures = (self.failures + 1).min(8);
            self.pause = context.rng.range(2.0, 5.0) * f64::from(self.failures);
            self.stroll(context);
            self.rescue(context);

            return;
        }

        if let Some(claim) = task.work.claim() {
            context.claim(claim);
        }

        self.failures = 0;
        self.lost = 0;
        self.activity = task.label;
        self.task = Some(task);
        self.remaining = None;
    }

    fn carry_out(&mut self, context: &mut Context<'_>, seconds: f64) {
        let Some(task) = self.task else { return };

        if self.walker.is_moving() {
            return;
        }

        // Just arrived.
        if self.remaining.is_none() {
            let here = self.walker.tile();

            // The way was blocked part of the way there.
            if (here.x - task.stand.x).abs() > 1 || (here.y - task.stand.y).abs() > 1 {
                self.drop_task(context);
                self.pause = 1.0;

                return;
            }

            // People turn to whatever they are working on.
            if let Some(at) = task.look {
                let (x, y) = work::aim(context.grid, task.stand, at);

                self.walker.look_at(x, y);
            }
        }

        // The practised work faster, and work teaches.
        let past_first = f64::from(self.level(levels::cap(context.age)) - 1);
        let pace = if task.busy {
            1.0 + levels::SPEED * past_first
        } else {
            1.0
        };
        let remaining = self.remaining.unwrap_or(task.seconds) - seconds * pace;

        if task.busy {
            self.experience += seconds;
        }

        if remaining > 0.0 {
            self.remaining = Some(remaining);

            return;
        }

        self.task = None;
        self.remaining = None;
        self.pause = 0.2;

        if let Some(claim) = task.work.claim() {
            context.claims.remove(&claim);
        }

        let empty_handed = self.load.is_none();

        work::finish(context, self, task.work);

        // And now and then bring home a little more.
        if empty_handed
            && self.job.gathers()
            && let Some(load) = self.load.as_mut()
            && matches!(load.goal, Goal::Store)
            && context.rng.chance(levels::EXTRA * past_first)
        {
            load.amount += 1;
        }
    }

    /// Heads for a home, or the campfire, goes in on arrival and stays there.
    fn take_cover(&mut self, context: &mut Context<'_>, seconds: f64) {
        if self
            .indoors
            .is_some_and(|id| context.grid.buildings.contains_key(&id))
        {
            return;
        }

        self.indoors = None;

        if self.task.is_some() {
            self.drop_task(context);
        }

        let Some((id, door)) = context.shelter(self.id) else {
            return;
        };
        let hurt = self.hurt > 0.0;

        self.activity = if hurt {
            "Going to rest"
        } else {
            "Turning in for the night"
        };
        // The hurt limp home.
        self.walker.footing = if hurt {
            0.6
        } else {
            context.footing(self.walker.tile())
        };
        self.walker.update(context.grid, context.terrain, seconds);

        if self.walker.is_moving() {
            return;
        }

        // Somebody who cannot get home beds down where they are.
        if self.walker.tile() == door || !self.walker.go_to(context.grid, context.terrain, door, FAR) {
            self.indoors = Some(id);
            self.activity = if hurt { "Resting indoors" } else { "Asleep" };
        }
    }

    /// A short walk near the middle of the camp while there is nothing to do.
    fn stroll(&mut self, context: &mut Context<'_>) {
        let target = context.site.moved(context.rng.int(-6, 6), context.rng.int(-3, 5));

        self.walker.go_to(context.grid, context.terrain, target, NEAR);
    }

    /// Somebody walled in, who can no longer get back to camp, is helped out.
    fn rescue(&mut self, context: &mut Context<'_>) {
        self.lost += 1;

        if self.lost < 4 {
            return;
        }

        self.lost = 0;

        let mut probe = self.walker.clone();

        if !probe.go_to(context.grid, context.terrain, context.site, FAR) {
            self.walker.stop();
            (self.walker.x, self.walker.y) = middle_of(context.site.moved(0, 2));
        }
    }
}
