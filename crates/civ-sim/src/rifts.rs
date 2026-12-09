//! Chaos broken out in a place. It ripens while nobody sees to it, and is ended either by paying for a quick
//! fix or by sending people to contain it, which takes longer and brings something back. Strangers at the
//! edge come and go the same way, though they are no rift. Holding one open and warding it off come with
//! Flux.

use civ_content::band::Band;
use serde::{Deserialize, Serialize};

use crate::{Blocked, Good, Sim, Tile, calendar::DAY_SECONDS, fire::flammable, path::walk_cost, people};

/// A new rift's strength, and the seconds one takes to ripen untended, then lingers before burning itself
/// out.
const START: f64 = 0.35;
const RIPEN: f64 = DAY_SECONDS * 1.2;
const LINGER: f64 = DAY_SECONDS * 1.3;
/// Seconds it takes one skilled person to contain a young rift.
const CONTAIN: f64 = 55.0;
/// How long strangers wait, and days between their visits.
const VISIT: f64 = DAY_SECONDS * 0.8;
const VISIT_EVERY: f64 = 3.5;
/// How long a mark is left on the land.
const STAIN: f64 = DAY_SECONDS * 1.5;
/// How often a hollow takes from the stores.
const TAKES: f64 = DAY_SECONDS / 6.0;
/// What each rift bought off adds to the price of the next, and how much of that is forgotten in a day.
const DEARER: f64 = 0.45;
const FORGOTTEN: f64 = 0.6;
/// A rift this strong is dangerous to tend, and on average hurts somebody once in this many seconds.
const DANGEROUS: f64 = 0.65;
const HARM_EVERY: f64 = 180.0;
/// How far from a ripe rift crops, roads and minds are taken.
const WIDE: f64 = 12.0;
/// What holding one open takes in Flux, and how strong it is kept.
pub const ANCHOR_COST: f64 = 8.0;
const HELD: f64 = 0.6;
/// How often a hollow held open gives stone, an echo knowledge, and a silence takes heat away.
const GIVES_STONE: f64 = DAY_SECONDS / 8.0;
const GIVES_KNOWLEDGE: f64 = DAY_SECONDS / 4.0;
const GIVES_QUIET: f64 = DAY_SECONDS / 8.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub enum RiftKind {
    Leak,
    Blight,
    Whispers,
    Embers,
    TimePocket,
    Bloom,
    Hollow,
    Echo,
    Silence,
    Strangers,
}

/// What a kind of rift is, what ending it takes and what containing it brings.
#[derive(Debug, Clone, Copy)]
pub struct RiftDef {
    pub name: &'static str,
    pub text: &'static str,
    /// The quick fix, and what it takes in wood, stone and food.
    pub pay: &'static str,
    pub cost: (u32, u32, u32),
    /// Flux and knowledge for containing it by hand.
    pub reward: (f64, f64),
    /// What happens when it is left to ripen.
    pub threat: &'static str,
}

impl RiftKind {
    /// What breaks out. Strangers visit instead.
    pub const BREAKS: [Self; 9] = [
        Self::Leak,
        Self::Blight,
        Self::Whispers,
        Self::Embers,
        Self::TimePocket,
        Self::Bloom,
        Self::Hollow,
        Self::Echo,
        Self::Silence,
    ];

    pub fn is_visit(self) -> bool {
        self == Self::Strangers
    }

    /// What holding it open gives, if it can be.
    pub const fn held(self) -> Option<&'static str> {
        match self {
            Self::TimePocket => Some("Crops inside grow three times as fast, in any season"),
            Self::Bloom => Some("Foragers gather from it without end, winter too"),
            Self::Hollow => Some("Gives up stone, a load at a time"),
            Self::Echo => Some("The doubles can be questioned: knowledge, steadily"),
            Self::Silence => Some("Held small and still, it keeps chaos low"),
            Self::Leak | Self::Blight | Self::Whispers | Self::Embers | Self::Strangers => None,
        }
    }

    pub const fn def(self) -> RiftDef {
        let (name, text, pay, cost, reward, threat) = match self {
            Self::Leak => (
                "Flux leak",
                "Raw Flux seeps from a crack in the ground. The air around it hums.",
                "Wall it in",
                (0, 15, 0),
                (3.0, 0.0),
                "Left alone it tears open a second crack",
            ),
            Self::Blight => (
                "Creeping blight",
                "Grey rot spreads through the soil. Nothing near it will grow.",
                "Burn offerings",
                (0, 0, 20),
                (0.0, 5.0),
                "Left alone it takes every crop within reach",
            ),
            Self::Whispers => (
                "Whispering ground",
                "Voices rise from nowhere. People who stray close lose their thread.",
                "Feast the fear away",
                (0, 0, 15),
                (0.0, 8.0),
                "Left alone somebody follows the voices and is gone",
            ),
            Self::Embers => (
                "Ember rift",
                "The earth glows from beneath and spits sparks.",
                "Smother it",
                (25, 0, 0),
                (2.0, 0.0),
                "Left alone it sets buildings alight",
            ),
            Self::TimePocket => (
                "Time pocket",
                "It is winter in one patch of ground. People who step inside grow slow and cold.",
                "Burn it warm",
                (20, 0, 0),
                (2.0, 6.0),
                "Left alone it freezes every crop within reach",
            ),
            Self::Bloom => (
                "Wild bloom",
                "Growth gone mad: caps taller than a child push up through the paving.",
                "Cut it back",
                (0, 0, 15),
                (2.0, 4.0),
                "Left alone it swallows the roads about it",
            ),
            Self::Hollow => (
                "Hollow",
                "A pit with no bottom, and stones hanging above it. Things stored nearby go missing.",
                "Fill it in",
                (0, 20, 0),
                (2.0, 3.0),
                "Left alone it swallows a good share of the stores",
            ),
            Self::Echo => (
                "Echo",
                "People near it are walked beside by thin copies of themselves.",
                "Drum them away",
                (0, 0, 15),
                (0.0, 10.0),
                "Left alone those caught in it forget which of them they are",
            ),
            Self::Silence => (
                "Silence",
                "Colour and sound drain out of a patch of the village. Lamps die and work stops.",
                "Light it up",
                (20, 0, 0),
                (2.0, 0.0),
                "Left alone it spreads its hush over everything near",
            ),
            Self::Strangers => (
                "Strangers at the edge",
                "Two travellers, thin and wary, wait to be asked in.",
                "Take them in",
                (0, 0, 15),
                (0.0, 0.0),
                "Ignored, they move on",
            ),
        };

        RiftDef {
            name,
            text,
            pay,
            cost,
            reward,
            threat,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Rift {
    pub id: u32,
    pub kind: RiftKind,
    pub tile: Tile,
    /// From 0 to 1, when it does its worst.
    pub strength: f64,
    /// How far those sent have got with it, from 0 to 1.
    pub contained: f64,
    /// Seconds it has lasted.
    age: f64,
    erupted: bool,
    /// Seconds towards the next thing it takes, or gives.
    tally: f64,
    /// Held open with Flux.
    #[serde(default)]
    pub anchored: bool,
}

impl Rift {
    /// Seconds it has lasted.
    pub fn age(&self) -> f64 {
        self.age
    }

    /// How far it is felt, in tiles.
    pub fn reach(&self) -> f64 {
        if self.kind.is_visit() {
            1.5
        } else {
            2.5 + self.strength * 4.5
        }
    }

    /// Doing harm: neither a visit nor held open.
    pub fn is_loose(&self) -> bool {
        !self.kind.is_visit() && !self.anchored
    }

    pub fn covers(&self, tile: Tile) -> bool {
        self.away(tile) <= self.reach()
    }

    pub fn away(&self, tile: Tile) -> f64 {
        libm::hypot((tile.x - self.tile.x) as f64, (tile.y - self.tile.y) as f64)
    }
}

/// A mark left on the land where something broke out, fading with time.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Stain {
    pub kind: RiftKind,
    pub tile: Tile,
    /// In tiles.
    pub radius: f64,
    from: f64,
    until: f64,
}

impl Stain {
    /// How much of it is left, from 0 to 1.
    pub fn left(&self, now: f64) -> f64 {
        ((self.until - now) / (self.until - self.from)).clamp(0.0, 1.0)
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Rifts {
    pub list: Vec<Rift>,
    pub stains: Vec<Stain>,
    /// How many have lately been bought off, which makes the next dearer.
    bought: f64,
    next_id: u32,
    /// Count down to the next outbreak and the next visit.
    next_in: f64,
    visit_in: f64,
}

impl Default for Rifts {
    fn default() -> Self {
        Self {
            list: Vec::new(),
            stains: Vec::new(),
            bought: 0.0,
            next_id: 1,
            next_in: 0.4,
            visit_in: 1.0,
        }
    }
}

/// Days between outbreaks, and how many can be loose at once.
const fn outbreaks(band: Band) -> Option<(f64, usize)> {
    match band {
        Band::Stagnation => None,
        Band::Flow => Some((2.2, 1)),
        Band::Turmoil => Some((1.4, 2)),
        Band::Collapse => Some((0.9, 3)),
    }
}

const COMPASS: [&str; 8] = [
    "east",
    "south-east",
    "south",
    "south-west",
    "west",
    "north-west",
    "north",
    "north-east",
];

impl Sim {
    pub fn rift(&self, id: u32) -> Option<&Rift> {
        self.chaos.rifts.list.iter().find(|rift| rift.id == id)
    }

    /// The chaos loose just now, visits and what is held open aside.
    pub(crate) fn loose(&self) -> impl Iterator<Item = &Rift> {
        self.chaos.rifts.list.iter().filter(|rift| rift.is_loose())
    }

    /// The rifts held open.
    pub(crate) fn anchored(&self) -> impl Iterator<Item = &Rift> {
        self.chaos.rifts.list.iter().filter(|rift| rift.anchored)
    }

    /// Where something is, as seen from the camp.
    pub fn whereabouts(&self, tile: Tile) -> String {
        let (dx, dy) = ((tile.x - self.site.x) as f64, (tile.y - self.site.y) as f64);
        let distance = libm::hypot(dx, dy);

        if distance < 5.0 {
            return "in the camp".to_owned();
        }

        let sector = libm::floor(libm::atan2(dy, dx) / std::f64::consts::FRAC_PI_4 + 0.5) as i64;
        let way = COMPASS[sector.rem_euclid(8) as usize];

        format!("{way} of camp, {:.0} tiles", libm::floor(distance + 0.5))
    }

    /// A walkable spot some way from another, favouring heated districts and shunning wards.
    pub(crate) fn spot_near(&mut self, around: Tile, from: f64, to: f64) -> Option<Tile> {
        self.spot(around, (from, to), true)
    }

    fn spot(&mut self, around: Tile, (from, to): (f64, f64), shun: bool) -> Option<Tile> {
        let mut best: Option<(Tile, f64)> = None;

        for _ in 0..24 {
            let angle = self.rng.range(0.0, std::f64::consts::TAU);
            let distance = self.rng.range(from, to);
            let tile = around.moved(
                libm::floor(libm::cos(angle) * distance + 0.5) as i64,
                libm::floor(libm::sin(angle) * distance + 0.5) as i64,
            );

            let taken =
                walk_cost(&self.grid, &self.terrain)(tile).is_none() || self.grid.building_at(tile).is_some();

            if taken || (shun && self.grid.warded(tile)) {
                continue;
            }

            let heat = self.heat.at(tile) + self.rng.range(0.0, 0.25);

            if best.is_none_or(|(_, held)| heat > held) {
                best = Some((tile, heat));
            }
        }

        best.map(|(tile, _)| tile)
    }

    /// Where a kind of rift likes to appear.
    fn place_for(&mut self, kind: RiftKind) -> Option<Tile> {
        use RiftKind as Kind;

        let corners = |wanted: &dyn Fn(&crate::grid::Building) -> bool| -> Vec<Tile> {
            self.grid
                .buildings
                .values()
                .filter(|building| wanted(building))
                .map(|building| Tile::new(building.area.x, building.area.y))
                .collect()
        };
        let (favoured, (from, to)) = match kind {
            Kind::Strangers => (Vec::new(), (7.0, 11.0)),
            Kind::Blight => (corners(&|building| building.crop.is_some()), (4.0, 9.0)),
            Kind::Whispers => (corners(&|building| building.kind.beds() > 0), (4.0, 9.0)),
            Kind::Echo => (corners(&|building| building.kind.beds() > 0), (3.0, 7.0)),
            Kind::Silence => (corners(&|_| true), (3.0, 7.0)),
            Kind::TimePocket => (corners(&|building| building.crop.is_some()), (3.0, 6.0)),
            Kind::Bloom => (self.grid.roads.keys().copied().collect(), (1.0, 4.0)),
            Kind::Hollow => (
                corners(&|building| building.kind == civ_content::building::BuildingKind::Storehouse),
                (3.0, 6.0),
            ),
            Kind::Leak | Kind::Embers => (corners(&|_| true), (7.0, 20.0)),
        };
        let around = self.rng.pick(&favoured).copied().unwrap_or(self.site);

        // Wards hold off chaos, not travellers.
        self.spot(around, (from, to), !kind.is_visit())
    }

    /// Breaks something out, where it likes or at a tile given. Returns its number.
    pub fn break_out(&mut self, kind: RiftKind, at: Option<Tile>) -> Option<u32> {
        let tile = match at {
            Some(tile) => tile,
            None => self.place_for(kind)?,
        };
        let id = self.chaos.rifts.next_id;

        self.chaos.rifts.next_id += 1;
        self.chaos.rifts.list.push(Rift {
            id,
            kind,
            tile,
            strength: START,
            contained: 0.0,
            age: 0.0,
            erupted: false,
            tally: 0.0,
            anchored: false,
        });

        let words = format!("{} {}.", kind.def().name, self.whereabouts(tile));

        self.tell_about(words, !kind.is_visit(), Some(id));

        Some(id)
    }

    /// Lets one of the things that break out do so.
    pub(crate) fn break_something_out(&mut self) {
        if let Some(&kind) = self.rng.pick(&RiftKind::BREAKS) {
            self.break_out(kind, None);
        }
    }

    /// Starts outbreaks and visits as they fall due.
    pub(crate) fn brew_rifts(&mut self, days: f64) {
        if let Some((every, most)) = outbreaks(self.band()) {
            self.chaos.rifts.next_in -= days / every;

            if self.chaos.rifts.next_in <= 0.0 && self.loose().count() < most {
                self.chaos.rifts.next_in = self.rng.range(0.7, 1.35);
                self.break_something_out();
            }
        }

        self.chaos.rifts.visit_in -= days / VISIT_EVERY;

        if self.chaos.rifts.visit_in <= 0.0 && self.chaos.rifts.list.iter().all(|rift| !rift.kind.is_visit())
        {
            self.chaos.rifts.visit_in = self.rng.range(0.7, 1.35);
            self.break_out(RiftKind::Strangers, None);
        }
    }

    /// Takes one away, leaving its mark.
    fn end_rift(&mut self, id: u32) -> Option<Rift> {
        let at = self.chaos.rifts.list.iter().position(|rift| rift.id == id)?;
        let rift = self.chaos.rifts.list.remove(at);

        if !rift.kind.is_visit() {
            self.chaos.rifts.stains.push(Stain {
                kind: rift.kind,
                tile: rift.tile,
                radius: rift.reach() * 0.8,
                from: self.elapsed,
                until: self.elapsed + STAIN,
            });
        }

        for villager in &mut self.people {
            if villager.mission == Some(id) {
                villager.recall();
            }
        }

        Some(rift)
    }

    /// What ending a rift at once would take just now, in wood, stone and food.
    pub fn price_of(&self, rift: &Rift) -> (u32, u32, u32) {
        let (wood, stone, food) = rift.kind.def().cost;
        let markup = if rift.kind.is_visit() {
            1.0
        } else {
            1.0 + self.chaos.rifts.bought * DEARER
        };
        let dear = |amount: u32| libm::ceil(f64::from(amount) * markup) as u32;

        (dear(wood), dear(stone), dear(food))
    }

    pub(crate) fn check_pay(&self, id: u32) -> Result<(), Blocked> {
        let rift = self.rift(id).ok_or(Blocked::NothingThere)?;
        let (wood, stone, food) = self.price_of(rift);
        let free = self.available();
        let short = |need: u32, have: u32| need > 0 && have < need;

        if short(wood, free.0) || short(stone, free.1) || (food > 0 && self.stock.food() < f64::from(food)) {
            Err(Blocked::CannotAfford)
        } else {
            Ok(())
        }
    }

    /// The quick fix: it costs, and it brings nothing back.
    pub(crate) fn pay(&mut self, id: u32) {
        let Some((wood, stone, food)) = self.rift(id).map(|rift| self.price_of(rift)) else {
            return;
        };
        let Some(rift) = self.end_rift(id) else {
            return;
        };

        self.stock.wood -= f64::from(wood);
        self.stock.stone -= f64::from(stone);
        self.stock.lose_food(f64::from(food));

        if rift.kind.is_visit() {
            for _ in 0..2 {
                let newcomer = people::newcomer(self.next_person, &self.people, self.site, &mut self.rng);

                self.next_person += 1;
                self.tell(format!("{} has come to live here.", newcomer.name), false);
                self.people.push(newcomer);
            }

            self.stir(5.0);
        } else {
            let def = rift.kind.def();

            self.chaos.rifts.bought += 1.0;
            // Seeing to trouble settles people a little.
            self.stir(-2.0);
            self.tell(
                format!("{}: {}. It is over.", def.name, def.pay.to_lowercase()),
                false,
            );
        }
    }

    pub(crate) fn dismiss(&mut self, id: u32) {
        self.end_rift(id);
    }

    /// The one best suited and nearest to be sent next.
    fn helper_for(&self, rift: &Rift) -> Option<usize> {
        let worth = |villager: &people::Villager| {
            villager.job.containing() * 100.0 - rift.away(villager.walker.tile())
        };

        self.people
            .iter()
            .enumerate()
            .filter(|(_, villager)| {
                villager.job.containing() > 0.0 && villager.mission.is_none() && villager.hurt <= 0.0
            })
            .max_by(|a, b| worth(a.1).total_cmp(&worth(b.1)))
            .map(|(index, _)| index)
    }

    pub(crate) fn check_send(&self, id: u32) -> Result<(), Blocked> {
        let rift = self
            .rift(id)
            .filter(|rift| rift.is_loose())
            .ok_or(Blocked::NothingThere)?;

        self.helper_for(rift).map(|_| ()).ok_or(Blocked::Nobody)
    }

    /// Sends one more to contain a rift.
    pub(crate) fn send(&mut self, id: u32) {
        let Some(index) = self.rift(id).and_then(|rift| self.helper_for(rift)) else {
            return;
        };
        let (mut context, people) = self.split();

        people[index].send(&mut context, id);
    }

    /// Calls the last of those sent back.
    pub(crate) fn recall(&mut self, id: u32) {
        if let Some(villager) = self
            .people
            .iter_mut()
            .rev()
            .find(|villager| villager.mission == Some(id))
        {
            villager.recall();
        }
    }

    /// How many have been sent to a rift.
    pub fn sent_to(&self, id: u32) -> usize {
        self.people
            .iter()
            .filter(|villager| villager.mission == Some(id))
            .count()
    }

    /// Seconds until a rift does its worst if things stay as they are, if it is ripening at all.
    pub fn ripens_in(&self, id: u32) -> Option<f64> {
        let rift = self
            .rift(id)
            .filter(|rift| rift.is_loose() && !rift.erupted && !self.grid.warded(rift.tile))?;
        let skill: f64 = self
            .people
            .iter()
            .filter(|villager| villager.mission == Some(id) && rift.covers(villager.walker.tile()))
            .map(|villager| villager.job.containing())
            .sum();

        (skill < 1.0).then(|| (1.0 - rift.strength) / ((1.0 - skill) * self.ripening(rift)))
    }

    /// How much of its strength an untended rift gains in a second. Where chaos runs high, more.
    fn ripening(&self, rift: &Rift) -> f64 {
        let fed = 1.0 + ((self.chaos.level - 45.0) / 90.0).max(0.0) + self.heat.at(rift.tile).max(0.0) * 0.4;

        0.75 * fed / RIPEN
    }

    /// Containing one brings something back. One left to ripen before it is closed is worth more.
    fn contain(&mut self, id: u32) {
        let Some(rift) = self.end_rift(id) else {
            return;
        };
        let def = rift.kind.def();
        let worth = 1.0 + (rift.strength - 0.3).max(0.0) * 1.2;
        let flux = libm::ceil(def.reward.0 * worth);
        let knowledge = libm::floor(def.reward.1 * worth + 0.5);

        self.stock.flux += flux;
        self.stock.knowledge += knowledge;
        self.stir(-5.0);

        let gained: Vec<String> = [("flux", flux), ("knowledge", knowledge)]
            .into_iter()
            .filter(|&(_, amount)| amount > 0.0)
            .map(|(name, amount)| format!("{name} +{amount:.0}"))
            .collect();

        self.tell(format!("{} contained: {}.", def.name, gained.join(", ")), false);
    }

    /// Time passing for everything that has broken out.
    pub(crate) fn run_rifts(&mut self, seconds: f64) {
        let rifts = &mut self.chaos.rifts;

        rifts.bought = (rifts.bought - FORGOTTEN * seconds / DAY_SECONDS).max(0.0);
        rifts.stains.retain(|stain| stain.until > self.elapsed);

        let ids: Vec<u32> = rifts.list.iter().map(|rift| rift.id).collect();

        for id in ids {
            self.run_rift(id, seconds);
        }
    }

    fn run_rift(&mut self, id: u32, seconds: f64) {
        let Some(at) = self.chaos.rifts.list.iter().position(|rift| rift.id == id) else {
            return;
        };

        self.chaos.rifts.list[at].age += seconds;

        if self.chaos.rifts.list[at].kind.is_visit() {
            if self.chaos.rifts.list[at].age > VISIT {
                self.end_rift(id);
                self.tell("The strangers have moved on.".to_owned(), false);
            }

            return;
        }

        // What is held open stays just as it is.
        if self.chaos.rifts.list[at].anchored {
            self.give(at, seconds);

            return;
        }

        self.take(at, seconds);

        let rift = self.chaos.rifts.list[at].clone();
        let helpers: Vec<u32> = self
            .people
            .iter()
            .filter(|villager| villager.mission == Some(id) && rift.covers(villager.walker.tile()))
            .map(|villager| villager.id)
            .collect();
        let skill: f64 = self
            .people
            .iter()
            .filter(|villager| helpers.contains(&villager.id))
            .map(|villager| villager.job.containing())
            .sum();

        if skill > 0.0 {
            self.chaos.rifts.list[at].contained += seconds * skill / (CONTAIN * (0.5 + rift.strength));

            // Tending a ripe one is dangerous work.
            if rift.strength > DANGEROUS && !self.in_grace() && self.rng.chance(seconds / HARM_EVERY) {
                let who = self.rng.pick(&helpers).copied();

                if let Some(index) = self.people.iter().position(|villager| Some(villager.id) == who) {
                    self.injure(index, "got too close to the chaos");
                }
            }
        }

        // A single capable pair of hands is enough to hold it where it is, and so is a ward.
        if skill < 1.0 && !self.grid.warded(rift.tile) {
            let gained = (1.0 - skill) * seconds * self.ripening(&rift);
            let rift = &mut self.chaos.rifts.list[at];

            rift.strength = (rift.strength + gained).min(1.0);
        }

        let rift = &self.chaos.rifts.list[at];

        if rift.contained >= 1.0 {
            self.contain(id);
        } else if rift.strength >= 1.0 && !rift.erupted && !self.in_grace() {
            self.chaos.rifts.list[at].erupted = true;
            self.erupt(&self.chaos.rifts.list[at].clone());
        } else if rift.age > RIPEN + LINGER {
            let name = rift.kind.def().name;

            self.end_rift(id);
            self.tell(format!("{name} has burned itself out."), false);
        }
    }

    pub(crate) fn check_anchor(&self, id: u32) -> Result<(), Blocked> {
        self.rift(id)
            .filter(|rift| rift.kind.held().is_some() && !rift.anchored)
            .ok_or(Blocked::NothingThere)?;

        if self.stock.flux < ANCHOR_COST {
            Err(Blocked::CannotAfford)
        } else {
            Ok(())
        }
    }

    /// Spends Flux to hold a rift open and take what it gives.
    pub(crate) fn anchor(&mut self, id: u32) {
        let Some(rift) = self.chaos.rifts.list.iter_mut().find(|rift| rift.id == id) else {
            return;
        };

        rift.anchored = true;
        rift.strength = HELD;
        rift.contained = 0.0;
        rift.tally = 0.0;

        let name = rift.kind.def().name;

        self.stock.flux -= ANCHOR_COST;

        for villager in &mut self.people {
            if villager.mission == Some(id) {
                villager.recall();
            }
        }

        self.tell(format!("{name} is anchored."), false);
    }

    /// Gives up a rift held open, which closes with nothing more to show for it.
    pub(crate) fn close(&mut self, id: u32) {
        self.end_rift(id);
    }

    /// Anchored rifts held by no ward must be paid for, or they break loose and start afresh.
    pub(crate) fn tend_anchors(&mut self, days: f64) {
        let held: Vec<u32> = self.anchored().map(|rift| rift.id).collect();

        for id in held {
            let Some(at) = self.chaos.rifts.list.iter().position(|rift| rift.id == id) else {
                continue;
            };
            let upkeep = crate::flux::ANCHOR_UPKEEP * days;

            if self.grid.warded(self.chaos.rifts.list[at].tile) {
                continue;
            }

            if self.stock.flux >= upkeep {
                self.stock.flux -= upkeep;

                continue;
            }

            let rift = &mut self.chaos.rifts.list[at];

            rift.anchored = false;
            rift.strength = 0.5;
            rift.age = 0.0;
            rift.erupted = false;

            let name = rift.kind.def().name;

            self.tell(
                format!("{name} is no longer anchored: it has broken loose."),
                true,
            );
        }
    }

    /// What a rift held open gives up as time goes by.
    fn give(&mut self, at: usize, seconds: f64) {
        let rift = &mut self.chaos.rifts.list[at];
        let every = match rift.kind {
            RiftKind::Hollow => GIVES_STONE,
            RiftKind::Echo => GIVES_KNOWLEDGE,
            RiftKind::Silence => GIVES_QUIET,
            RiftKind::Leak
            | RiftKind::Blight
            | RiftKind::Whispers
            | RiftKind::Embers
            | RiftKind::TimePocket
            | RiftKind::Bloom
            | RiftKind::Strangers => return,
        };

        rift.tally += seconds;

        if rift.tally < every {
            return;
        }

        rift.tally = 0.0;

        let (kind, tile) = (rift.kind, rift.tile);

        if kind == RiftKind::Hollow && self.stock.stone < self.room(Good::Stone) {
            self.stock.stone += 1.0;
        } else if kind == RiftKind::Echo {
            self.stock.knowledge += 1.0;
        } else if kind == RiftKind::Silence {
            self.scar(tile, -0.05);
        }
    }

    /// What a rift takes while it is loose.
    fn take(&mut self, at: usize, seconds: f64) {
        if self.in_grace() {
            return;
        }

        let rift = self.chaos.rifts.list[at].clone();

        match rift.kind {
            RiftKind::Silence => self.hush(&rift, rift.reach(), 3.0),
            RiftKind::Hollow => {
                let tally = &mut self.chaos.rifts.list[at].tally;

                *tally += seconds;

                if *tally < TAKES {
                    return;
                }

                *tally = 0.0;

                let most = if self.stock.wood >= self.stock.stone {
                    &mut self.stock.wood
                } else {
                    &mut self.stock.stone
                };

                if *most >= 3.0 {
                    *most -= 3.0;
                } else {
                    self.stock.lose_food(2.0);
                }
            }
            RiftKind::Bloom => {
                if self.rng.chance(seconds / 50.0) {
                    self.swallow_roads(&rift, rift.reach(), 1);
                }
            }
            _ => {}
        }
    }

    /// Puts everything within reach of a silence out of use for a while.
    fn hush(&mut self, rift: &Rift, reach: f64, seconds: f64) {
        let until = self.elapsed + seconds;

        for building in self.grid.buildings.values_mut() {
            let area = building.area;
            let away = libm::hypot(
                area.x as f64 + area.width as f64 / 2.0 - rift.tile.x as f64,
                area.y as f64 + area.height as f64 / 2.0 - rift.tile.y as f64,
            );

            if away <= reach && building.kind != civ_content::building::BuildingKind::Campfire {
                building.stilled = building.stilled.max(until);
            }
        }
    }

    /// Takes the nearest stretches of road within a reach. Returns how many.
    fn swallow_roads(&mut self, rift: &Rift, reach: f64, most: usize) -> usize {
        let mut near: Vec<Tile> = self
            .grid
            .roads
            .keys()
            .copied()
            .filter(|&tile| rift.away(tile) <= reach)
            .collect();

        near.sort_by(|&a, &b| rift.away(a).total_cmp(&rift.away(b)));
        near.truncate(most);

        for tile in &near {
            self.grid.roads.remove(tile);
        }

        if !near.is_empty() {
            self.grid.forget();
        }

        near.len()
    }

    fn kill_crops(&mut self, rift: &Rift) {
        for building in self.grid.buildings.values_mut() {
            let corner = Tile::new(building.area.x, building.area.y);

            if building.stands()
                && rift.away(corner) < WIDE
                && let Some(crop) = &mut building.crop
            {
                crop.growth = 0.0;
                crop.loads = 0;
            }
        }
    }

    /// The worst a rift can do, once it has ripened.
    fn erupt(&mut self, rift: &Rift) {
        // Somebody standing in it when it breaks is likely hurt.
        let caught = self.people.iter().position(|villager| {
            villager.indoors.is_none() && villager.hurt <= 0.0 && rift.covers(villager.walker.tile())
        });

        if let Some(index) = caught
            && self.rng.chance(0.6)
        {
            self.injure(index, "was caught as the rift broke");
        }

        self.stir(3.0);
        self.scar(rift.tile, 0.5);

        match rift.kind {
            RiftKind::Leak => {
                if let Some(second) = self.spot_near(rift.tile, 6.0, 10.0) {
                    self.break_out(RiftKind::Leak, Some(second));
                }
            }
            RiftKind::Blight => {
                self.kill_crops(rift);
                self.tell("The blight has taken the nearby crops.".to_owned(), true);
            }
            RiftKind::TimePocket => {
                self.kill_crops(rift);

                let caught = self
                    .people
                    .iter()
                    .position(|villager| villager.indoors.is_none() && rift.covers(villager.walker.tile()));

                if let Some(index) = caught {
                    self.injure(index, "was caught in the sudden frost");
                }

                self.tell("A hard frost has killed the nearby crops.".to_owned(), true);
            }
            RiftKind::Hollow => {
                let wood = libm::floor(self.stock.wood * 0.3);
                let stone = libm::floor(self.stock.stone * 0.3);

                self.stock.wood -= wood;
                self.stock.stone -= stone;
                self.stock.lose_food(self.stock.food() * 0.2);
                self.tell(
                    format!("The hollow has swallowed {wood:.0} wood, {stone:.0} stone and much food."),
                    true,
                );
            }
            RiftKind::Echo => {
                let caught: Vec<usize> = (0..self.people.len())
                    .filter(|&index| rift.away(self.people[index].walker.tile()) < WIDE)
                    .take(3)
                    .collect();

                for &index in &caught {
                    self.sulk(index, DAY_SECONDS / 2.0);
                    self.people[index].activity = "Not sure which of them they are";
                }

                self.tell(
                    format!("{} people no longer know which of them they are.", caught.len()),
                    true,
                );
            }
            RiftKind::Silence => {
                self.hush(rift, WIDE, DAY_SECONDS);
                self.tell("The silence has spread over everything near it.".to_owned(), true);
            }
            RiftKind::Bloom => {
                let swallowed = self.swallow_roads(rift, 9.0, 8);

                self.tell(
                    format!("The bloom has swallowed {swallowed} tiles of road."),
                    true,
                );
            }
            RiftKind::Whispers => {
                if self.people.len() > 1 {
                    let index = self.rng.int(0, self.people.len() as i64 - 1) as usize;
                    let name = self.people[index].name;

                    self.remove_person(index);
                    self.tell(
                        format!("{name} followed the voices and was not seen again."),
                        true,
                    );
                }
            }
            RiftKind::Embers => {
                let mut near: Vec<(f64, u32)> = self
                    .grid
                    .buildings
                    .values()
                    .filter(|building| flammable(building))
                    .map(|building| {
                        (
                            rift.away(Tile::new(building.area.x, building.area.y)),
                            building.id,
                        )
                    })
                    .collect();

                near.sort_by(|a, b| a.0.total_cmp(&b.0));

                for (_, id) in near.into_iter().take(2) {
                    self.ignite(id);
                }
            }
            RiftKind::Strangers => {}
        }
    }
}
