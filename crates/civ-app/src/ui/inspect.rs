//! What the card at the side says about whatever has been clicked, taken from the rules. All three kinds of
//! thing fill the same shape, so that they are laid out alike.

use civ_content::{
    animal::{Sleeps, Species},
    breed::Breed,
    building::{BuildingKind, Surface},
    job::Job,
    place::PlaceKind,
};
use civ_render::{sprites::Gait, village::Subject};
use civ_sim::{
    Blocked, Command, Sim, Tile,
    calendar::DAY_SECONDS,
    districts::{LEVELS, reach, reach_at, serving},
    flux::{self, FEED_COST, FEED_UPKEEP, SETTLE_COST, WARD_REACH, WARD_UPKEEP},
    frontier::Country,
    grid::Building,
    levels,
    people::Villager,
    rifts::RiftKind,
    wildlife::Life,
};

use super::model::Broken;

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
    Beast(Species, Option<Breed>),
    /// An animal chaos has not touched, or what is left of one: grazing, a body or bones.
    Animal(Species, Gait),
    Place(PlaceKind, Country),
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

/// Something a building's card offers to do.
#[derive(Debug, Clone)]
pub(crate) struct Offer {
    pub(crate) label: String,
    pub(crate) tip: String,
    pub(crate) blocked: Option<&'static str>,
    pub(crate) command: Command,
}

/// What can be done from the card.
#[derive(Debug, Clone)]
pub(crate) enum Deeds {
    Person {
        id: u32,
        job: Job,
    },
    Building {
        id: u32,
        razing: bool,
        hearth: bool,
        widening: bool,
        offers: Vec<Offer>,
    },
    Rift(Broken),
    Beast {
        id: u32,
        spared: bool,
    },
    Place,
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

fn names<'a>(people: impl Iterator<Item = &'a Villager>) -> String {
    let names: Vec<&str> = people.map(|villager| villager.name).collect();

    if names.is_empty() {
        "Nobody".to_owned()
    } else {
        names.join(", ")
    }
}

/// How good somebody is at their trade, and how far on towards being better. The idle have none.
fn practice(sim: &Sim, villager: &Villager) -> Option<Meter> {
    if villager.job == Job::Idle {
        return None;
    }

    let cap = levels::cap(sim.age);
    let level = villager.level(cap);
    let title = levels::title(level);
    let on = levels::progress(villager.experience, cap);
    let held = if on.is_none() && level < 10 {
        " · all this age allows"
    } else {
        ""
    };

    Some(Meter {
        label: format!("Level {level} · {title}{held}"),
        at: on.unwrap_or(1.0),
        tone: Tone::Good,
    })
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
        meters: practice(sim, villager).into_iter().collect(),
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

    if building.infused {
        state = ("Fed with Flux", Tone::Good);
    }

    if building.dark {
        state = ("Dark", Tone::Bad);
        warnings.push("There is no Flux for it to burn");
    }

    if building.woken {
        state = ("Woken", Tone::Bad);
        warnings.push("It will not work until it settles");
    }

    if building.taint > 0.0 {
        meters.push(Meter {
            label: format!("Stained {:.0}%", building.taint * 100.0),
            at: building.taint,
            tone: Tone::Bad,
        });
    }

    if let Some(site) = building.site {
        let (what, done) = if site.widening {
            (state, "Widening")
        } else {
            (("Being built", Tone::Plain), "Built")
        };

        state = what;
        meters.push(Meter {
            label: format!("{done} {:.0}%", site.progress * 100.0),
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

    if let Some(crop) = building.crop.filter(|_| building.stands()) {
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

    if kind.beds() > 0 {
        let beds = sim.beds_in(building);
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

    if let Some(room) = flux::holds(kind) {
        rows.push((
            "Holds",
            format!("{:.0} of {room:.0} Flux", sim.flux_held(building.id)),
        ));
    }

    if kind == BuildingKind::WardStone {
        rows.push(("Ring", format!("{WARD_REACH:.0} tiles about")));
        rows.push(("Burns", format!("{WARD_UPKEEP:.0} Flux a day")));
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

/// How far a building that serves its surroundings reaches, and what that takes in.
fn districts(sim: &Sim, building: &Building) -> Option<Section> {
    let (near, all) = sim.covered(building)?;
    let level = building.level();
    let among = match building.kind {
        BuildingKind::Windmill => "fields",
        BuildingKind::MarketStall => "homes",
        BuildingKind::Signpost | BuildingKind::Workshop | BuildingKind::Smithy => "people now",
        _ => "buildings",
    };
    let mut rows = vec![
        ("Level", format!("{level} of {LEVELS}")),
        ("Reach", format!("{:.0} tiles", reach(building)?)),
        ("Takes in", format!("{near} of {all} {among}")),
    ];

    if level < LEVELS {
        rows.push((
            "Next level",
            format!("{:.0} tiles", reach_at(building, level + 1)?),
        ));
    }

    Some(Section { title: "Reach", rows })
}

/// What can be done to a building besides taking it down: widening it, and feeding it with Flux.
fn offers(sim: &Sim, building: &Building) -> Vec<Offer> {
    let id = building.id;
    let blocked = |command: Command| sim.check(&command).err();
    let offer = |label: String, tip: String, command: Command| Offer {
        label,
        tip,
        blocked: blocked(command).map(Blocked::reason),
        command,
    };
    let mut offers = Vec::new();
    let widen = Command::Widen { id };

    if serving(building.kind).is_some() && building.stands() && building.level() < LEVELS {
        let (wood, stone) = Sim::widening_cost(building);
        let price: Vec<String> = [(wood, "wood"), (stone, "stone")]
            .into_iter()
            .filter(|&(amount, _)| amount > 0)
            .map(|(amount, name)| format!("{amount} {name}"))
            .collect();

        if blocked(widen) != Some(Blocked::Busy) {
            offers.push(offer(
                format!("Widen: {}", price.join(", ")),
                "Makes it reach farther. Builders do the work".to_owned(),
                widen,
            ));
        }
    }

    let Some(boon) = flux::boon(building.kind) else {
        return offers;
    };
    let feed = Command::Feed { id };

    if building.woken {
        offers.push(offer(
            format!("Settle: {SETTLE_COST:.0} Flux"),
            "Quiets it at once. Left alone it settles in time".to_owned(),
            Command::Settle { id },
        ));
    } else if building.infused {
        offers.push(offer(
            "Stop feeding".to_owned(),
            "Its stain fades with time".to_owned(),
            Command::Starve { id },
        ));
    } else if building.stands()
        && !matches!(blocked(feed), Some(Blocked::NotKnownYet | Blocked::NothingThere))
    {
        offers.push(offer(
            format!("Feed: {FEED_COST:.0} Flux"),
            format!("{boon}. It drinks {FEED_UPKEEP:.0} Flux a day, and stains until it wakes"),
            feed,
        ));
    }

    offers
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
    let burns = if sim.can_burn(id) {
        "Can catch fire"
    } else {
        "Safe from fire"
    };
    let mut sections = Vec::new();

    if let Some(site) = building.site {
        let need = building.need();
        let arrived = [(0, need.wood, "Wood"), (1, need.stone, "Stone")]
            .into_iter()
            .filter(|&(_, need, _)| need > 0)
            .map(|(at, need, name)| (name, format!("{} of {need} brought", site.delivered[at])))
            .collect();

        sections.push(Section {
            title: "Waiting for",
            rows: arrived,
        });
    }

    if building.stands() {
        let rows = gives(sim, building);

        if !rows.is_empty() {
            sections.push(Section { title: "Gives", rows });
        }

        sections.extend(districts(sim, building));
    }

    sections.push(Section {
        title: "Place",
        rows: vec![
            ("Floor", ground.to_owned()),
            ("District", warmth(sim.heat.at(corner))),
            ("Fire", burns.to_owned()),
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
            widening: building.site.is_some_and(|site| site.widening),
            offers: offers(sim, building),
        },
    })
}

fn rift(sim: &Sim, broken: &Broken) -> Option<Card> {
    let rift = sim.rift(broken.id)?;
    let def = rift.kind.def();
    let visit = rift.kind.is_visit();
    let state = if visit {
        ("Waiting", Tone::Plain)
    } else if rift.anchored {
        ("Held open", Tone::Good)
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

    if let Some(gift) = rift.kind.held().filter(|_| rift.anchored) {
        sections.insert(
            0,
            Section {
                title: "Held open",
                rows: vec![("Gives", gift.to_owned())],
            },
        );
    } else if !visit {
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
        warnings: if rift.anchored {
            vec!["Drinks 1 Flux a day, unless a ward holds it"]
        } else {
            vec![def.threat]
        },
        meters,
        sections,
        deeds: Deeds::Rift(broken.clone()),
    })
}

/// A marked beast: what can be seen of it, what it is worth and the danger of going after it.
fn beast(sim: &Sim, id: u32) -> Option<Card> {
    let (animal, mark) = sim.beast(id)?;
    let species = animal.species;
    let def = mark.breed.map(Breed::def);
    let risk = def.map_or(0.18, |def| def.risk);
    let danger = if risk > 0.25 {
        "Great"
    } else if risk > 0.15 {
        "Real"
    } else {
        "Some"
    };
    let (name, sort, text, ways) = match def {
        Some(def) => (def.name, "A great beast".to_owned(), def.text, def.ways),
        None => (
            "Not right",
            format!("A marked {}", species.def().name),
            "It stands too still, in the wrong place, looking the wrong way.",
            "It makes for people and fields, and chaos gathers where it goes.",
        ),
    };
    let state = if mark.spared {
        ("Left alone", Tone::Plain)
    } else {
        ("To be hunted", Tone::Bad)
    };
    let after = if mark.spared {
        "Hunters and wardens keep away"
    } else {
        "Hunters and wardens go after it when it comes near enough"
    };

    Some(Card {
        picture: Picture::Beast(species, mark.breed),
        name,
        sort,
        state,
        about: text,
        warnings: vec![ways],
        meters: Vec::new(),
        sections: vec![Section {
            title: "About it",
            rows: vec![
                ("Flux in it", Sim::flux_in(species, mark.breed).to_string()),
                ("Danger", format!("{danger} to whoever brings it down")),
                ("Where", capital(&sim.whereabouts(animal.walker.tile()))),
                ("Orders", after.to_owned()),
            ],
        }],
        deeds: Deeds::Beast {
            id,
            spared: mark.spared,
        },
    })
}

/// A kind's name standing alone.
fn called(species: Species) -> &'static str {
    match species {
        Species::Deer => "Deer",
        Species::Sheep => "Sheep",
        Species::Boar => "Boar",
        Species::Wolf => "Wolf",
        Species::Hare => "Hare",
        Species::Mammoth => "Mammoth",
        Species::Reindeer => "Reindeer",
        Species::SnowFox => "Snow fox",
        Species::PolarBear => "Polar bear",
        Species::Chicken => "Chicken",
    }
}

/// Any animal, living or dead: what it is up to, and what there is to be had from it.
fn animal(sim: &Sim, id: u32) -> Option<Card> {
    let animal = sim.animal(id)?;
    let species = animal.species;
    let def = species.def();
    let here = capital(&sim.whereabouts(animal.walker.tile()));
    let kind = if animal.is_kept() {
        "One of the camp's"
    } else if def.game {
        "Game for hunters"
    } else {
        "Wild"
    };
    let left = |until: f64| time((until - sim.elapsed).max(0.0));
    let (state, gait, about, section) = match animal.life {
        Life::Alive => {
            let state = if animal.resting {
                "Asleep"
            } else if animal.walker.is_moving() {
                "On the move"
            } else {
                "At ease"
            };
            let habit = match def.sleeps {
                Sleeps::Night => "Sleeps by night",
                Sleeps::Day => "Sleeps by day",
                Sleeps::Between(..) => "Naps at its own hours",
            };
            let rows = vec![
                ("Meat on it", def.meat.to_string()),
                ("Habit", habit.to_owned()),
                ("Where", here),
            ];

            ((state, Tone::Good), Gait::Graze, kind, ("About it", rows))
        }
        Life::Body { meat, until } => {
            let rows = vec![
                ("Meat", meat.to_string()),
                ("Bare bones in", left(until)),
                ("Where", here),
            ];
            let about = "Hunters will carry off what is on it before it spoils.";

            (("Dead", Tone::Bad), Gait::Body, about, ("On the body", rows))
        }
        Life::Bones { until, .. } => {
            let rows = vec![
                ("Meat", "Nothing left".to_owned()),
                ("Gone in", left(until)),
                ("Where", here),
            ];

            let about = "Picked clean.";

            (("Bones", Tone::Plain), Gait::Bones, about, ("On the bones", rows))
        }
        Life::Gone { .. } => return None,
    };

    Some(Card {
        picture: Picture::Animal(species, gait),
        name: called(species),
        sort: "Animal".to_owned(),
        state,
        about,
        warnings: Vec::new(),
        meters: Vec::new(),
        sections: vec![Section {
            title: section.0,
            rows: section.1,
        }],
        deeds: Deeds::Place,
    })
}

/// An old place out in the wild.
fn place(sim: &Sim, number: u32) -> Option<Card> {
    let place = *sim.frontier.places.get(number as usize)?;
    let def = place.kind.def();

    Some(Card {
        picture: Picture::Place(place.kind, sim.country(place.tile)),
        name: def.name,
        sort: "An old place".to_owned(),
        state: ("Not searched", Tone::Plain),
        about: def.about,
        warnings: Vec::new(),
        meters: Vec::new(),
        sections: vec![Section {
            title: "About it",
            rows: vec![
                ("Holds", def.promise.to_owned()),
                ("Where", capital(&sim.whereabouts(place.tile))),
                ("Searching", "Parties cannot be sent out yet".to_owned()),
            ],
        }],
        deeds: Deeds::Place,
    })
}

/// The card of a subject, if it is still there.
pub(crate) fn card(sim: &Sim, rifts: &[Broken], subject: Subject) -> Option<Card> {
    match subject {
        Subject::Person(id) => person(sim, id),
        Subject::Building(id) => building(sim, id),
        Subject::Beast(id) => beast(sim, id).or_else(|| animal(sim, id)),
        Subject::Place(number) => place(sim, number),
        Subject::Rift(id) => rifts
            .iter()
            .find(|broken| broken.id == id)
            .and_then(|broken| rift(sim, broken)),
    }
}
