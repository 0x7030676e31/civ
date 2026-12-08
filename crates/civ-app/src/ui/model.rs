//! What the interface shows of a game, taken from the rules.

use std::collections::BTreeMap;

use civ_content::{
    age::Age,
    building::{BuildingKind, Surface},
    job::Job,
    season::Season,
};
use civ_sim::{
    Blocked, Command, Dealing, Good, Sim,
    calendar::{self, DAYS_PER_SEASON},
    chaos::{Deed, Force},
    rifts::RiftKind,
    sky,
};

/// What has been clicked on.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Subject {
    Person(u32),
    Building(u32),
    Rift(u32),
}

/// What the card at the side tells.
#[derive(Debug, Clone)]
pub(crate) enum Card {
    Person(Person),
    Building(House),
    Rift(Broken),
}

#[derive(Debug, Clone)]
pub(crate) struct Person {
    pub(crate) id: u32,
    pub(crate) name: &'static str,
    pub(crate) job: Job,
    pub(crate) doing: &'static str,
    pub(crate) carrying: String,
    pub(crate) inside: Option<&'static str>,
    pub(crate) hurt: bool,
}

#[derive(Debug, Clone)]
pub(crate) struct House {
    pub(crate) id: u32,
    pub(crate) kind: BuildingKind,
    pub(crate) age: &'static str,
    pub(crate) warnings: Vec<&'static str>,
    /// How far an unfinished one is, and what has arrived for it.
    pub(crate) site: Option<(f64, String)>,
    pub(crate) facts: Vec<(&'static str, String)>,
    pub(crate) razing: bool,
    pub(crate) hearth: bool,
}

/// Something broken out, as its card tells it.
#[derive(Debug, Clone)]
pub(crate) struct Broken {
    pub(crate) id: u32,
    pub(crate) kind: RiftKind,
    pub(crate) name: &'static str,
    pub(crate) whereabouts: String,
    pub(crate) text: &'static str,
    pub(crate) threat: &'static str,
    /// Strangers, who are no rift.
    pub(crate) visit: bool,
    pub(crate) strength: f64,
    pub(crate) contained: f64,
    pub(crate) sent: usize,
    pub(crate) pay: &'static str,
    pub(crate) price: String,
    pub(crate) no_pay: Option<&'static str>,
    pub(crate) no_send: Option<&'static str>,
}

#[derive(Debug, Clone)]
pub(crate) struct Villager {
    pub(crate) id: u32,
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
                name: def.name,
                whereabouts: sim.whereabouts(rift.tile),
                text: def.text,
                threat: def.threat,
                visit: rift.kind.is_visit(),
                strength: rift.strength,
                contained: rift.contained,
                sent: sim.sent_to(rift.id),
                pay: def.pay,
                price: price.join(", "),
                no_pay: why(rift.id, Dealing::Pay),
                no_send: why(rift.id, Dealing::Send),
            }
        })
        .collect()
}

fn person(sim: &Sim, id: u32) -> Option<Person> {
    let villager = sim.people.iter().find(|villager| villager.id == id)?;

    Some(Person {
        id,
        name: villager.name,
        job: villager.job,
        doing: villager.activity,
        carrying: villager.load.map_or_else(
            || "Nothing".to_owned(),
            |load| format!("{} {}", load.amount, load.good.name().to_lowercase()),
        ),
        inside: villager
            .indoors
            .and_then(|home| sim.grid.buildings.get(&home))
            .map(|home| home.kind.def().name),
        hurt: villager.hurt > 0.0,
    })
}

fn house(sim: &Sim, id: u32) -> Option<House> {
    let building = sim.grid.buildings.get(&id)?;
    let def = building.kind.def();
    let mut warnings = Vec::new();

    if building.fire.is_some() {
        warnings.push("On fire! Wardens, builders and idle hands fight it");
    }

    if building.stilled > sim.elapsed {
        warnings.push("Out of use for a while");
    }

    if building.razing.is_some() {
        warnings.push("Marked to be taken down");
    }

    let site = building.site.map(|site| {
        let arrived: Vec<String> = [(0, def.cost.wood, "wood"), (1, def.cost.stone, "stone")]
            .into_iter()
            .filter(|&(_, need, _)| need > 0)
            .map(|(at, need, name)| format!("{name} {} of {need}", site.delivered[at]))
            .collect();

        (site.progress, format!("Delivered: {}", arrived.join(", ")))
    });
    let mut facts = Vec::new();
    let floor = sim.grid.floor_under(building);

    if building.kind.beds() > 0 && building.site.is_none() {
        let inside: Vec<&str> = sim
            .people
            .iter()
            .filter(|villager| villager.indoors == Some(id))
            .map(|villager| villager.name)
            .collect();

        facts.push((
            "Beds",
            (u32::from(building.kind.beds()) + u32::from(floor.saturating_sub(1))).to_string(),
        ));
        facts.push((
            "Inside",
            if inside.is_empty() {
                "nobody".to_owned()
            } else {
                inside.join(", ")
            },
        ));
    }

    if let Some(crop) = building.crop.filter(|_| building.site.is_none()) {
        facts.push((
            "Crop",
            if crop.loads > 0 {
                format!("Wheat, ripe: {} loads to bring in", crop.loads)
            } else {
                format!("Wheat, {:.0}% grown", crop.growth * 100.0)
            },
        ));
    }

    if let Some(surface) = Surface::ALL
        .into_iter()
        .find(|surface| !surface.is_road() && surface.grade() == floor)
    {
        facts.push(("Floor", surface.def().name.to_owned()));
    }

    facts.push(("Size", format!("{} × {} tiles", def.footprint.0, def.footprint.1)));

    Some(House {
        id,
        kind: building.kind,
        age: def.age.def().name,
        warnings,
        site,
        facts,
        razing: building.razing.is_some(),
        hearth: building.kind == BuildingKind::Campfire,
    })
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
        self.card = subject.and_then(|subject| match subject {
            Subject::Person(id) => person(sim, id).map(Card::Person),
            Subject::Building(id) => house(sim, id).map(Card::Building),
            Subject::Rift(id) => self
                .rifts
                .iter()
                .find(|broken| broken.id == id)
                .cloned()
                .map(Card::Rift),
        });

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
            .map(|news| (news.text.clone(), news.bad))
            .collect();
        self.villagers = sim
            .people
            .iter()
            .map(|villager| Villager {
                id: villager.id,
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
