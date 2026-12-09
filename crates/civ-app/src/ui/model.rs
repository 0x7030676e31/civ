//! What the interface shows of a game, taken from the rules.

use std::collections::BTreeMap;

use civ_content::{age::Age, job::Job, season::Season};
use civ_sim::{
    Blocked, Command, Dealing, Good, Sim,
    calendar::{self, DAYS_PER_SEASON},
    chaos::{Deed, Force},
    rifts::RiftKind,
    sky,
};

/// A piece of news.
#[derive(Debug, Clone)]
pub(crate) struct Message {
    pub(crate) text: String,
    pub(crate) bad: bool,
    /// The moment it happened, which tells it from others.
    pub(crate) at: u64,
    /// The thing broken out that it announces.
    pub(crate) about: Option<u32>,
}

/// Something broken out, as its card tells it.
#[derive(Debug, Clone)]
pub(crate) struct Broken {
    pub(crate) id: u32,
    pub(crate) kind: RiftKind,
    /// How ripe it has grown, from 0 to 1.
    pub(crate) strength: f32,
    pub(crate) name: &'static str,
    pub(crate) whereabouts: String,
    pub(crate) threat: &'static str,
    /// Strangers, who are no rift.
    pub(crate) visit: bool,
    pub(crate) sent: usize,
    pub(crate) pay: &'static str,
    pub(crate) price: String,
    pub(crate) no_pay: Option<&'static str>,
    pub(crate) no_send: Option<&'static str>,
    /// What holding it open would give, if it can be.
    pub(crate) holds: Option<&'static str>,
    pub(crate) anchored: bool,
    pub(crate) no_anchor: Option<&'static str>,
}

use super::{
    Subject,
    inspect::{self, Card},
};

#[derive(Debug, Clone)]
pub(crate) struct Villager {
    pub(crate) id: u32,
    pub(crate) name: &'static str,
    pub(crate) job: Job,
    pub(crate) hurt: bool,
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
    /// News, newest last.
    pub(crate) messages: Vec<Message>,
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
    pub(crate) sources: Vec<Force>,
    pub(crate) sinks: Vec<Force>,
    /// Knowledge come upon in a day.
    pub(crate) insight: f64,
    /// How far towards the Grand Chaos, in percent.
    pub(crate) doom: f32,
    /// Why each deed cannot be done now, if it cannot.
    pub(crate) deeds: [Option<&'static str>; 2],
    pub(crate) villagers: Vec<Villager>,
    pub(crate) rifts: Vec<Broken>,
    /// About what has been clicked.
    pub(crate) card: Option<Card>,
}

fn broken(sim: &Sim) -> Vec<Broken> {
    let why = |id, dealing| {
        sim.check(&Command::Rift { id, dealing })
            .err()
            .map(Blocked::reason)
    };

    sim.chaos
        .rifts
        .list
        .iter()
        .map(|rift| {
            let def = rift.kind.def();
            let (wood, stone, food) = sim.price_of(rift);
            let price: Vec<String> = [(wood, "wood"), (stone, "stone"), (food, "food")]
                .into_iter()
                .filter(|&(amount, _)| amount > 0)
                .map(|(amount, name)| format!("{amount} {name}"))
                .collect();

            Broken {
                id: rift.id,
                kind: rift.kind,
                strength: rift.strength as f32,
                name: def.name,
                whereabouts: sim.whereabouts(rift.tile),
                threat: def.threat,
                visit: rift.kind.is_visit(),
                sent: sim.sent_to(rift.id),
                pay: def.pay,
                price: price.join(", "),
                no_pay: why(rift.id, Dealing::Pay),
                no_send: why(rift.id, Dealing::Send),
                holds: rift.kind.held(),
                anchored: rift.anchored,
                no_anchor: why(rift.id, Dealing::Anchor),
            }
        })
        .collect()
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
            insight: 0.0,
            doom: 0.0,
            deeds: [None, None],
            villagers: Vec::new(),
            rifts: Vec::new(),
            card: None,
        }
    }

    /// Fills the card about what has been clicked. It says whether that is still there.
    pub(crate) fn inspect(&mut self, sim: &Sim, subject: Option<Subject>) -> bool {
        self.card = subject.and_then(|subject| inspect::card(sim, &self.rifts, subject));

        self.card.is_some() || subject.is_none()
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
        self.flux = Held {
            amount: sim.stock.flux as u32,
            room: sim.flux_room() as u32,
        };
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
        self.chaos = (sim.chaos.level as f32, pressure.target as f32);
        self.sources = pressure.sources;
        self.sinks = pressure.sinks;
        self.insight = sim.insight();
        self.doom = sim.chaos.clock as f32;
        self.deeds = Deed::ALL.map(|deed| sim.check(&Command::Deed(deed)).err().map(Blocked::reason));
        self.knowledge = sim.stock.knowledge as u32;
        self.rifts = broken(sim);
        self.messages = sim
            .news
            .iter()
            .map(|news| Message {
                text: news.text.clone(),
                bad: news.bad,
                at: news.at.to_bits(),
                about: news.about,
            })
            .collect();
        self.villagers = sim
            .people
            .iter()
            .map(|villager| Villager {
                id: villager.id,
                name: villager.name,
                job: villager.job,
                hurt: villager.hurt > 0.0,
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
