//! What the card at the side says about whatever has been clicked, taken from the rules. All three kinds of
//! thing fill the same shape, so that they are laid out alike.

use civ_content::{
    building::{BuildingKind, Surface},
    job::Job,
};
use civ_sim::{Sim, Tile, calendar::DAY_SECONDS, grid::Building, rifts::RiftKind};

use super::model::Broken;

/// What has been clicked on.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Subject {
    Person(u32),
    Building(u32),
    Rift(u32),
}

/// Whether something is worth a colour.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Tone {
    Plain,
    Good,
    Bad,
}

#[derive(Debug, Clone, Copy)]
pub(crate) enum Picture {
    Person(Job),
    Building(BuildingKind),
    Rift(RiftKind),
}

#[derive(Debug, Clone)]
pub(crate) struct Meter {
    pub(crate) label: String,
    /// From 0 to 1.
    pub(crate) at: f64,
    pub(crate) tone: Tone,
}

#[derive(Debug, Clone)]
pub(crate) struct Section {
    pub(crate) title: &'static str,
    pub(crate) rows: Vec<(&'static str, String)>,
}

/// What can be done from the card.
#[derive(Debug, Clone)]
pub(crate) enum Deeds {
    Person { id: u32, job: Job },
    Building { id: u32, razing: bool, hearth: bool },
    Rift(Broken),
}

#[derive(Debug, Clone)]
pub(crate) struct Card {
    pub(crate) picture: Picture,
    pub(crate) name: &'static str,
    /// What sort of thing it is.
    pub(crate) sort: String,
    /// How it is just now, in a word or few.
    pub(crate) state: (&'static str, Tone),
    pub(crate) about: &'static str,
    pub(crate) warnings: Vec<&'static str>,
    pub(crate) meters: Vec<Meter>,
    pub(crate) sections: Vec<Section>,
    pub(crate) deeds: Deeds,
}

/// A length of time in days, or in minutes and seconds when short.
fn time(seconds: f64) -> String {
    if seconds >= DAY_SECONDS {
        format!("{:.1} days", seconds / DAY_SECONDS)
    } else {
        format!("{}:{:02}", seconds as u32 / 60, seconds as u32 % 60)
    }
}

/// Words that stand alone begin with a capital.
fn capital(words: &str) -> String {
    let mut letters = words.chars();

    letters
        .next()
        .map_or_else(String::new, |first| first.to_uppercase().chain(letters).collect())
}

fn warmth(heat: f64) -> String {
    let word = if heat > 0.5 {
        "Seething"
    } else if heat > 0.1 {
        "Restless"
    } else if heat < -0.1 {
        "Soothed"
    } else {
        "Calm"
    };

    format!("{word} ({heat:+.1})")
}

fn names<'a>(people: impl Iterator<Item = &'a civ_sim::people::Villager>) -> String {
    let names: Vec<&str> = people.map(|villager| villager.name).collect();

    if names.is_empty() {
        "Nobody".to_owned()
    } else {
        names.join(", ")
    }
}

fn person(sim: &Sim, id: u32) -> Option<Card> {
    let villager = sim.people.iter().find(|villager| villager.id == id)?;
    let job = villager.job.def();
    let state = if villager.hurt > 0.0 {
        ("Injured", Tone::Bad)
    } else if villager.sulking > 0.0 {
        ("Will not work", Tone::Bad)
    } else if villager.indoors.is_some() {
        ("Indoors", Tone::Plain)
    } else if villager.mission.is_some() {
        ("Sent to a rift", Tone::Plain)
    } else if villager.job == Job::Idle {
        ("Waiting for work", Tone::Plain)
    } else {
        ("Up and about", Tone::Good)
    };
    let carrying = villager.load.map_or_else(
        || "Nothing".to_owned(),
        |load| format!("{} {}", load.amount, load.good.name().to_lowercase()),
    );
    let health = if villager.hurt > 0.0 {
        format!("Mends in {}", time(villager.hurt))
    } else {
        "Well".to_owned()
    };
    let home = sim
        .home_of(id)
        .and_then(|home| sim.grid.buildings.get(&home))
        .map_or("None", |home| home.kind.def().name);
    let practice = if villager.job == Job::Idle {
        "None".to_owned()
    } else if villager.experience < DAY_SECONDS * 0.05 {
        "New to it".to_owned()
    } else {
        format!("{:.1} days at it", villager.experience / DAY_SECONDS)
    };
    let sendable = if villager.job.containing() > 0.0 {
        "Can be sent"
    } else {
        "Cannot be sent"
    };
    let mut warnings = Vec::new();

    if villager.hurt > 0.0 {
        warnings.push("Another blow before this mends could be the last");
    }

    if sim.hunger > 0.25 {
        warnings.push("Hungry, and slower for it");
    }

    Some(Card {
        picture: Picture::Person(villager.job),
        name: villager.name,
        sort: job.name.to_owned(),
        state,
        about: job.hint,
        warnings,
        meters: Vec::new(),
        sections: vec![
            Section {
                title: "Now",
                rows: vec![
                    ("Doing", villager.activity.to_owned()),
                    ("Carrying", carrying),
                    ("Where", capital(&sim.whereabouts(villager.walker.tile()))),
                ],
            },
            Section {
                title: "About them",
                rows: vec![
                    ("Health", health),
                    ("Sleeps", home.to_owned()),
                    ("Practice", practice),
                    ("Rifts", sendable.to_owned()),
                ],
            },
        ],
        deeds: Deeds::Person {
            id,
            job: villager.job,
        },
    })
}

/// How a building is: its state, what is wrong and what is under way.
fn condition(sim: &Sim, building: &Building) -> ((&'static str, Tone), Vec<&'static str>, Vec<Meter>) {
    let mut warnings = Vec::new();
    let mut meters = Vec::new();
    let mut state = ("Standing", Tone::Good);

    if let Some(site) = building.site {
        state = ("Being built", Tone::Plain);
        meters.push(Meter {
            label: format!("Built {:.0}%", site.progress * 100.0),
            at: site.progress,
            tone: Tone::Plain,
        });
    }

    if building.razing.is_some() {
        state = ("Coming down", Tone::Bad);
    }

    if building.stilled > sim.elapsed {
        state = ("Out of use", Tone::Bad);
        warnings.push("Nothing here works for a while");
    }

    if let Some(fire) = building.fire {
        state = ("On fire!", Tone::Bad);
        warnings.push("Wardens, builders and idle hands fight it");
        meters.push(Meter {
            label: format!("Burnt {:.0}%", fire.damage * 100.0),
            at: fire.damage,
            tone: Tone::Bad,
        });
    }

    if let Some(crop) = building.crop.filter(|_| building.site.is_none()) {
        let grown = if crop.loads > 0 { 1.0 } else { crop.growth };
        let label = if crop.loads > 0 {
            state = ("Ripe", Tone::Good);

            format!("Ripe: {} loads to bring in", crop.loads)
        } else {
            state = ("Growing", Tone::Good);

            format!("Wheat {:.0}% grown", grown * 100.0)
        };

        meters.push(Meter {
            label,
            at: grown,
            tone: Tone::Good,
        });
    }

    (state, warnings, meters)
}

/// What a building does for the camp.
fn gives(sim: &Sim, building: &Building) -> Vec<(&'static str, String)> {
    let mut rows = Vec::new();
    let kind = building.kind;
    let floor = sim.grid.floor_under(building);

    if kind.beds() > 0 {
        let beds = u32::from(kind.beds()) + u32::from(floor.saturating_sub(1));
        let sleepers = sim
            .people
            .iter()
            .filter(|villager| sim.home_of(villager.id) == Some(building.id));

        rows.push(("Beds", beds.to_string()));
        rows.push(("Sleeping", names(sleepers)));
    }

    if let Some(keeps) = Sim::keeps(kind) {
        rows.push(("Keeps", keeps.to_owned()));
    }

    if let Some((each, most)) = Sim::calms(kind) {
        rows.push(("Calms", format!("up to {each} each, {most} count")));
    }

    if building.crop.is_some() {
        let farmers = sim.people.iter().filter(|villager| villager.job == Job::Farmer);

        rows.push(("Farmers", farmers.count().to_string()));

        if let Some(seconds) = sim.crop_ready_in(building.id) {
            rows.push(("Ripe in", format!("about {}", time(seconds))));
        }
    }

    rows
}

fn building(sim: &Sim, id: u32) -> Option<Card> {
    let building = sim.grid.buildings.get(&id)?;
    let def = building.kind.def();
    let (state, warnings, meters) = condition(sim, building);
    let corner = Tile::new(building.area.x, building.area.y);
    let floor = sim.grid.floor_under(building);
    let ground = Surface::ALL
        .into_iter()
        .find(|surface| !surface.is_road() && surface.grade() == floor)
        .map_or("Bare ground", |surface| surface.def().name);
    let cost: Vec<String> = [(def.cost.wood, "wood"), (def.cost.stone, "stone")]
        .into_iter()
        .filter(|&(amount, _)| amount > 0)
        .map(|(amount, name)| format!("{amount} {name}"))
        .collect();
    let burns = if sim.can_burn(id) {
        "Can catch fire"
    } else {
        "Safe from fire"
    };
    let mut sections = Vec::new();

    if let Some(site) = building.site {
        let arrived = [(0, def.cost.wood, "Wood"), (1, def.cost.stone, "Stone")]
            .into_iter()
            .filter(|&(_, need, _)| need > 0)
            .map(|(at, need, name)| (name, format!("{} of {need} brought", site.delivered[at])))
            .collect();

        sections.push(Section {
            title: "Waiting for",
            rows: arrived,
        });
    } else {
        let rows = gives(sim, building);

        if !rows.is_empty() {
            sections.push(Section { title: "Gives", rows });
        }
    }

    sections.push(Section {
        title: "Place",
        rows: vec![
            ("Floor", ground.to_owned()),
            ("District", warmth(sim.heat.at(corner))),
            ("Fire", burns.to_owned()),
            (
                "Cost",
                if cost.is_empty() {
                    "Free".to_owned()
                } else {
                    cost.join(", ")
                },
            ),
        ],
    });

    Some(Card {
        picture: Picture::Building(building.kind),
        name: def.name,
        sort: format!(
            "{} · {} × {}",
            def.age.def().name,
            def.footprint.0,
            def.footprint.1
        ),
        state,
        about: def.use_text,
        warnings,
        meters,
        sections,
        deeds: Deeds::Building {
            id,
            razing: building.razing.is_some(),
            hearth: building.kind == BuildingKind::Campfire,
        },
    })
}

fn rift(sim: &Sim, broken: &Broken) -> Option<Card> {
    let rift = sim.rift(broken.id)?;
    let def = rift.kind.def();
    let visit = rift.kind.is_visit();
    let state = if visit {
        ("Waiting", Tone::Plain)
    } else if broken.sent > 0 {
        ("Being tended", Tone::Good)
    } else {
        ("Ripening", Tone::Bad)
    };
    let mut meters = Vec::new();
    let mut sections = vec![Section {
        title: "Where",
        rows: vec![
            ("From camp", capital(&broken.whereabouts)),
            ("Reach", format!("{:.0} tiles about", rift.reach())),
            ("District", warmth(sim.heat.at(rift.tile))),
        ],
    }];

    if !visit {
        meters.push(Meter {
            label: format!("Ripeness {:.0}%", rift.strength * 100.0),
            at: rift.strength,
            tone: Tone::Bad,
        });
        meters.push(Meter {
            label: format!("Contained {:.0}%", rift.contained * 100.0),
            at: rift.contained,
            tone: Tone::Good,
        });

        let reward: Vec<String> = [(def.reward.0, "Flux"), (def.reward.1, "knowledge")]
            .into_iter()
            .filter(|&(amount, _)| amount > 0.0)
            .map(|(amount, name)| format!("{amount:.0} {name} or more"))
            .collect();
        let sent = sim
            .people
            .iter()
            .filter(|villager| villager.mission == Some(rift.id));
        let mut rows = vec![("Sent", names(sent)), ("Brings", reward.join(", "))];

        if let Some(seconds) = sim.ripens_in(rift.id) {
            rows.push(("Breaks in", format!("about {}", time(seconds))));
        }

        sections.insert(
            0,
            Section {
                title: "Dealing with it",
                rows,
            },
        );
    }

    Some(Card {
        picture: Picture::Rift(rift.kind),
        name: def.name,
        sort: if visit { "Visitors" } else { "Chaos broken loose" }.to_owned(),
        state,
        about: def.text,
        warnings: vec![def.threat],
        meters,
        sections,
        deeds: Deeds::Rift(broken.clone()),
    })
}

/// The card of a subject, if it is still there.
pub(crate) fn card(sim: &Sim, rifts: &[Broken], subject: Subject) -> Option<Card> {
    match subject {
        Subject::Person(id) => person(sim, id),
        Subject::Building(id) => building(sim, id),
        Subject::Rift(id) => rifts
            .iter()
            .find(|broken| broken.id == id)
            .and_then(|broken| rift(sim, broken)),
    }
}
