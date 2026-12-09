//! The rules. A [`Sim`] holds one run; it is advanced a step at a time and changed only through commands. No
//! graphics, files or clocks: the same seed and commands always give the same village.

pub mod beasts;
pub mod calendar;
pub mod chaos;
pub mod districts;
pub mod fire;
pub mod flux;
mod founding;
pub mod frontier;
mod gather;
pub mod goods;
pub mod grid;
pub mod heat;
pub mod levels;
mod living;
mod orders;
mod pairs;
pub mod path;
pub mod people;
pub mod rifts;
pub mod save;
pub mod sea;
pub mod sky;
pub mod terrain;
pub mod tiles;
pub mod troubles;
pub mod walker;
pub mod wildlife;
pub mod work;

use std::collections::BTreeMap;

use civ_content::{
    age::Age,
    building::{BuildingKind, Surface},
    facing::Facing,
    job::Job,
    season::Season,
};
use civ_core::rng::Rng;
use civ_world::{generator::WorldGen, vegetation::Clearing};

use crate::{
    founding::{find_site, site_clearing},
    grid::{Grid, Material, Plan, Site},
    people::Villager,
    terrain::Terrain,
    work::{Claim, Context, Goal, Sought},
};
pub use crate::{
    goods::{Good, Stock},
    tiles::{Area, Tile},
};

/// Seconds of play that one step advances.
pub const STEP_SECONDS: f64 = 0.05;
/// How often what was cut down is given the chance to grow back, in seconds.
const GROWTH_EVERY: f64 = 2.0;
/// Fields start this far grown at a founding.
const FIRST_GROWTH: f64 = 0.6;

/// Something that happened, to be told to the player.
#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct News {
    pub text: String,
    pub bad: bool,
    /// When it happened, in seconds of play.
    pub at: f64,
    /// What broke out, if that is what it tells of.
    #[serde(default)]
    pub about: Option<u32>,
}

/// How many pieces of news are kept, and for how long.
const NEWS_KEPT: usize = 3;
const NEWS_SECONDS: f64 = 60.0;
/// How long a rise in level shows above somebody's head.
const RISEN_SECONDS: f64 = 4.0;
/// Seconds of rest an injury takes.
const HEALING: f64 = 1.5 * calendar::DAY_SECONDS;

/// Something the player asks for.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Command {
    /// Marks out a building site.
    Place {
        kind: BuildingKind,
        area: Area,
        facing: Facing,
    },
    /// Calls off an unfinished site, or marks a building to be taken down.
    Remove {
        id: u32,
    },
    /// Orders a road or floor on a tile.
    Pave {
        surface: Surface,
        tile: Tile,
    },
    /// Orders what is paved to be taken up, or calls off what was ordered there.
    TakeUp {
        tile: Tile,
    },
    /// Asks for the trees and boulders on a tile to be taken down, or calls that off.
    Mark {
        tile: Tile,
    },
    /// Moves one person from the unassigned into a job, or out of it to them.
    Reassign {
        job: Job,
        into: bool,
    },
    /// Gives one person a job.
    Assign {
        who: u32,
        job: Job,
    },
    /// Holds a gathering or a night of misrule.
    Deed(chaos::Deed),
    /// Does something about what has broken out.
    Rift {
        id: u32,
        dealing: Dealing,
    },
    /// Makes a building that serves its surroundings reach farther.
    Widen {
        id: u32,
    },
    /// Begins feeding a building with Flux, or stops.
    Feed {
        id: u32,
    },
    Starve {
        id: u32,
    },
    /// Pays to quiet a building that has woken.
    Settle {
        id: u32,
    },
    /// Calls hunters and wardens off a marked beast, or sets them on it.
    Spare {
        id: u32,
        spared: bool,
    },
    /// Turns the player's attention somewhere: the country about it comes to life.
    Watch {
        tile: Tile,
    },
}

/// What can be done about something broken out.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Dealing {
    /// Sends one more to contain it, and calls one back.
    Send,
    Recall,
    /// Ends it at once, for a price. Strangers are taken in this way.
    Pay,
    /// Sends strangers on their way.
    Dismiss,
    /// Spends Flux to hold it open and take what it gives.
    Anchor,
    /// Gives up one held open.
    Close,
}

/// Why a command cannot be carried out.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Blocked {
    NotKnownYet,
    CannotAfford,
    TooFar,
    AtLimit,
    GroundNotFree,
    /// The campfire is the heart of the camp.
    Hearth,
    NothingThere,
    /// Nobody is free to take the job, or nobody holds it.
    Nobody,
    DoneToday,
    /// It reaches as far as it can.
    Widest,
    /// Work is already under way on it.
    Busy,
    /// A woken building must settle before it is fed again.
    Woken,
}

impl Blocked {
    /// Said to the player.
    pub const fn reason(self) -> &'static str {
        match self {
            Blocked::NotKnownYet => "Not known yet in this age",
            Blocked::CannotAfford => "Not enough in store",
            Blocked::TooFar => "Too far from anything standing",
            Blocked::AtLimit => "There may be no more of these",
            Blocked::GroundNotFree => "The ground is not level and free",
            Blocked::Hearth => "The campfire cannot be removed",
            Blocked::NothingThere => "There is nothing there",
            Blocked::Nobody => "Nobody to move",
            Blocked::DoneToday => "Once a day is enough",
            Blocked::Widest => "It reaches as far as it can",
            Blocked::Busy => "Work is already under way",
            Blocked::Woken => "It has woken, and must settle first",
        }
    }
}

/// One run.
#[derive(Debug, serde::Serialize, serde::Deserialize)]
pub struct Sim {
    pub seed: String,
    #[serde(skip, default = "save::unmade")]
    pub terrain: Terrain,
    pub grid: Grid,
    pub stock: Stock,
    pub age: Age,
    /// Where the camp was founded.
    pub site: Tile,
    /// Seconds of play since the founding.
    pub elapsed: f64,
    pub people: Vec<Villager>,
    #[serde(with = "pairs")]
    claims: BTreeMap<Claim, f64>,
    fruitless: BTreeMap<Sought, f64>,
    rng: Rng,
    /// Seconds until things next grow back.
    growth_in: f64,
    /// How far behind the camp is on its meals: slower over a quarter, somebody leaves over one.
    pub hunger: f64,
    /// Days without firewood in winter.
    chilled: f64,
    told_hunger: f64,
    #[serde(skip)]
    shores: Option<Vec<gather::Shore>>,
    next_person: u32,
    pub news: Vec<News>,
    pub sky: sky::Sky,
    #[serde(default)]
    pub chaos: chaos::Chaos,
    #[serde(skip)]
    pub heat: heat::Heat,
    #[serde(default)]
    pub wild: wildlife::Wildlife,
    #[serde(default)]
    pub beasts: beasts::Beasts,
    #[serde(default)]
    pub sea: sea::Sea,
    #[serde(default)]
    pub frontier: frontier::Frontier,
    /// What work has brought about this step, for the settlement as a whole to take in.
    #[serde(skip)]
    happened: Vec<work::Happened>,
}

/// How far, in tiles, from something already standing a new building may go.
pub fn build_reach(age: Age) -> f64 {
    f64::from(8 + 2 * (age as u32 + 1))
}

impl Sim {
    /// Founds a camp in the world a seed makes.
    pub fn new(seed: &str) -> Self {
        let world = WorldGen::new(seed);
        let hash = world.seed();
        let mut rng = Rng::new(hash ^ 0x5e77);
        let site = find_site(&world);
        let mut terrain = Terrain::new(world);
        let mut grid = Grid::default();

        terrain.clear(site_clearing(site));
        founding::found(&mut grid, &terrain, site, &mut rng);

        for building in grid.buildings.values_mut() {
            if let Some(growth) = &mut building.crop {
                growth.growth = FIRST_GROWTH;
            }
        }

        let people = people::founders(site, &mut rng);
        let next_person = people.len() as u32 + 1;
        let mut sim = Self {
            hunger: 0.0,
            chilled: 0.0,
            told_hunger: -calendar::DAY_SECONDS,
            shores: None,
            next_person,
            news: Vec::new(),
            sky: sky::Sky::new(hash),
            chaos: chaos::Chaos::default(),
            heat: heat::Heat::default(),
            wild: wildlife::Wildlife::default(),
            beasts: beasts::Beasts::default(),
            sea: sea::Sea::default(),
            frontier: frontier::Frontier::default(),
            happened: Vec::new(),
            people,
            claims: BTreeMap::new(),
            fruitless: BTreeMap::new(),
            rng,
            growth_in: GROWTH_EVERY,
            seed: seed.to_owned(),
            terrain,
            grid,
            stock: Stock {
                wood: 50.0,
                stone: 20.0,
                berries: 30.0,
                fish: 0.0,
                grain: 40.0,
                flux: 0.0,
                knowledge: 0.0,
                meat: 0.0,
            },
            age: Age::Embers,
            site,
            elapsed: 0.0,
        };

        sim.settle_frontier();
        sim.settle_animals();
        sim.settle_sea();
        sim.settle_chaos();
        sim.tell(
            "Your people make camp. For 3 days nobody will starve or leave.".to_owned(),
            false,
        );

        sim
    }

    /// Whether the sun is down, when the camp sleeps.
    pub fn is_night(&self) -> bool {
        let (rise, set) = sky::sun(calendar::season_at(self.elapsed));

        !(rise..set).contains(&calendar::hour(self.elapsed))
    }

    /// Everybody's turn, and word of whoever has grown better at their trade by it.
    fn work(&mut self, seconds: f64) {
        let cap = levels::cap(self.age);
        let (mut context, people) = self.split();
        let mut risen = Vec::new();

        for villager in people {
            let was = villager.level(cap);

            villager.update(&mut context, seconds);

            let now = villager.level(cap);

            if now > was {
                villager.risen = RISEN_SECONDS;
                risen.push((villager.name, villager.job, now));
            }
        }

        for (name, job, level) in risen {
            let trade = job.def().name.to_lowercase();
            let title = levels::title(level).to_lowercase();

            self.tell(format!("{name} is now level {level} as {trade}: {title}."), false);
        }
    }

    /// The parts of the run a villager's turn works on, and the villagers.
    fn split(&mut self) -> (Context<'_>, &mut Vec<Villager>) {
        let stonecutters = self
            .people
            .iter()
            .filter(|villager| villager.job == Job::Stonecutter)
            .count();
        let night = self.is_night();
        let context = Context {
            age: self.age,
            terrain: &self.terrain,
            grid: &mut self.grid,
            stock: &mut self.stock,
            claims: &mut self.claims,
            fruitless: &mut self.fruitless,
            rng: &mut self.rng,
            now: self.elapsed,
            site: self.site,
            stonecutters,
            season: calendar::season_at(self.elapsed),
            night,
            sky: &self.sky,
            vigour: if self.hunger > 0.25 { 0.8 } else { 1.0 },
            shores: &mut self.shores,
            hottest: self.heat.hottest(),
            residue: &mut self.chaos.residue,
            rifts: &self.chaos.rifts.list,
            animals: &mut self.wild.animals,
            growths: &mut self.beasts.growths,
            happened: &mut self.happened,
            sea: &self.sea,
            frontier: &self.frontier,
            chaos: self.chaos.level,
            eased: &mut self.chaos.eased,
        };

        (context, &mut self.people)
    }

    pub(crate) fn tell(&mut self, text: String, bad: bool) {
        self.tell_about(text, bad, None);
    }

    pub(crate) fn tell_about(&mut self, text: String, bad: bool, about: Option<u32>) {
        self.news.push(News {
            text,
            bad,
            at: self.elapsed,
            about,
        });

        if self.news.len() > NEWS_KEPT {
            self.news.remove(0);
        }
    }

    /// Takes somebody out of the camp, freeing whatever they had reserved.
    pub(crate) fn remove_person(&mut self, index: usize) {
        let (mut context, people) = self.split();

        people[index].drop_task(&mut context);

        let gone = people.remove(index);

        // What they carried for a site is no longer on its way.
        if let Some(load) = gone.load
            && let Goal::Site(id) = load.goal
            && let Some(site) = self.grid.buildings.get_mut(&id).and_then(|b| b.site.as_mut())
        {
            let at = usize::from(load.good == Good::Stone);

            site.coming[at] = site.coming[at].saturating_sub(load.amount);
        }
    }

    /// A first injury lays somebody up; a second before it heals kills.
    pub(crate) fn injure(&mut self, index: usize, how: &str) {
        let name = self.people[index].name;

        if self.people[index].hurt > 0.0 {
            self.remove_person(index);
            self.tell(format!("{name} {how} again, and has died."), true);
        } else {
            self.people[index].hurt = HEALING;
            self.tell(format!("{name} {how}."), true);
        }
    }

    /// Keeps somebody from work for a while.
    pub(crate) fn sulk(&mut self, index: usize, seconds: f64) {
        let (mut context, people) = self.split();

        people[index].sulk(&mut context, seconds);
    }

    /// Sees to what work brought about.
    fn take_in(&mut self) {
        for happened in std::mem::take(&mut self.happened) {
            match happened {
                work::Happened::Slain { who, beast } => self.slain(who, beast),
                work::Happened::Ate => self.voices(),
            }
        }
    }

    /// Advances time by one step.
    pub fn step(&mut self) {
        let before = self.elapsed;

        self.elapsed += STEP_SECONDS;
        self.sky.update(self.season(), STEP_SECONDS);

        let people = self.people.iter_mut().map(|villager| &mut villager.walker);

        for walker in people.chain(self.wild.animals.iter_mut().map(|animal| &mut animal.walker)) {
            walker.settle();
        }

        self.work(STEP_SECONDS);

        self.take_in();
        self.run_wild(STEP_SECONDS);
        self.run_beasts(STEP_SECONDS);
        self.run_sea(STEP_SECONDS);
        self.live(before);
        self.brew(STEP_SECONDS);
        self.tend_flux(STEP_SECONDS);
        self.news.retain(|news| news.at + NEWS_SECONDS > self.elapsed);
        self.growth_in -= STEP_SECONDS;

        if self.growth_in <= 0.0 {
            self.growth_in += GROWTH_EVERY;
            self.grid.regrow(self.elapsed);
            self.look();
        }
    }

    pub fn season(&self) -> Season {
        calendar::season_at(self.elapsed)
    }

    /// Ground that was never overgrown, for drawing the land as the rules see it.
    pub fn clearings(&self) -> &[Clearing] {
        &self.terrain.clearings
    }

    /// Wood and stone not already promised to building sites and ordered paving.
    pub fn available(&self) -> (u32, u32) {
        let mut owed = [0_u32; 2];
        // What builders already carry towards paving has left the stores.
        let mut carried = [0_u32; 2];

        for building in self.grid.buildings.values() {
            if let Some(site) = building.site {
                for material in Material::BOTH {
                    owed[material as usize] += site.missing(material, building.need());
                }
            }
        }

        for plan in self.grid.plans.values() {
            if let Plan::Lay(surface) = plan {
                for material in Material::BOTH {
                    owed[material as usize] += material.of(surface.def().cost);
                }
            }
        }

        for load in self.people.iter().filter_map(|villager| villager.load) {
            if load.goal == Goal::Paving {
                carried[usize::from(load.good == Good::Stone)] += load.amount;
            }
        }

        let free = |held: u32, material: Material| {
            (held + carried[material as usize]).saturating_sub(owed[material as usize])
        };

        (
            free(self.stock.whole(Good::Wood), Material::Wood),
            free(self.stock.whole(Good::Stone), Material::Stone),
        )
    }

    /// The home somebody sleeps in, or the campfire if there is none.
    pub fn home_of(&self, who: u32) -> Option<u32> {
        self.grid.home_of(who)
    }

    /// Whether a building could catch fire now.
    pub fn can_burn(&self, id: u32) -> bool {
        self.grid.buildings.get(&id).is_some_and(fire::flammable)
    }

    /// Whether an area lies close enough to what already stands to be built on.
    pub fn in_reach(&self, area: Area) -> bool {
        let reach = build_reach(self.age);
        let mut standing = self
            .grid
            .buildings
            .values()
            .filter(|building| building.stands())
            .peekable();

        // With everything gone, the camp can be begun again where it first stood.
        if standing.peek().is_none() {
            return area.gap(Area::one(self.site)) <= reach;
        }

        standing.any(|other| area.gap(other.area) <= reach)
    }

    fn count(&self, kind: BuildingKind) -> usize {
        self.grid
            .buildings
            .values()
            .filter(|building| building.kind == kind)
            .count()
    }

    /// Beds in the homes that stand, floors included.
    pub fn beds(&self) -> u32 {
        self.grid
            .buildings
            .values()
            .filter(|building| building.kind.beds() > 0)
            .map(|building| self.beds_in(building))
            .sum()
    }

    /// Beds in one home: timber floors sleep one more, stone flags two, and Flux twice as many.
    pub fn beds_in(&self, building: &grid::Building) -> u32 {
        if building.kind.beds() == 0 {
            return 0;
        }

        let floor = self.grid.floor_under(building);
        let beds = u32::from(building.kind.beds()) + u32::from(floor.saturating_sub(1));

        beds * building.worth(self.elapsed) as u32
    }

    fn check_dealing(&self, id: u32, dealing: Dealing) -> Result<(), Blocked> {
        let there = |so: bool| {
            if so { Ok(()) } else { Err(Blocked::NothingThere) }
        };

        match dealing {
            Dealing::Send => self.check_send(id),
            Dealing::Pay => self.check_pay(id),
            Dealing::Recall if self.sent_to(id) == 0 => Err(Blocked::Nobody),
            Dealing::Recall => Ok(()),
            Dealing::Dismiss => there(self.rift(id).is_some_and(|rift| rift.kind.is_visit())),
            Dealing::Anchor => self.check_anchor(id),
            Dealing::Close => there(self.rift(id).is_some_and(|rift| rift.anchored)),
        }
    }

    /// Whether a command could be carried out now, and if not why.
    pub fn check(&self, command: &Command) -> Result<(), Blocked> {
        match *command {
            Command::Place { kind, area, .. } => {
                let def = kind.def();
                let (wood, stone) = self.available();
                // Whatever a building does not need never stands in its way.
                let short = |need: u16, have: u32| need > 0 && have < u32::from(need);

                if def.age > self.age {
                    Err(Blocked::NotKnownYet)
                } else if short(def.cost.wood, wood)
                    || short(def.cost.stone, stone)
                    || short(def.cost.flux, self.stock.flux.floor() as u32)
                {
                    Err(Blocked::CannotAfford)
                } else if !self.in_reach(area) {
                    Err(Blocked::TooFar)
                } else if kind
                    .limit()
                    .is_some_and(|most| self.count(kind) >= usize::from(most))
                {
                    Err(Blocked::AtLimit)
                } else if !self.grid.can_build(&self.terrain, area, kind) {
                    Err(Blocked::GroundNotFree)
                } else {
                    Ok(())
                }
            }
            Command::Remove { id } => match self.grid.buildings.get(&id) {
                None => Err(Blocked::NothingThere),
                Some(building) if building.kind == BuildingKind::Campfire => Err(Blocked::Hearth),
                Some(_) => Ok(()),
            },
            Command::Pave { surface, tile } => {
                let def = surface.def();
                let (wood, stone) = self.available();

                if def.age > self.age {
                    Err(Blocked::NotKnownYet)
                } else if !self.grid.wants(&self.terrain, surface, tile)
                    || self.grid.plans.get(&tile) == Some(&Plan::Lay(surface))
                {
                    Err(Blocked::GroundNotFree)
                } else if u32::from(def.cost.wood) > wood || u32::from(def.cost.stone) > stone {
                    Err(Blocked::CannotAfford)
                } else {
                    Ok(())
                }
            }
            Command::TakeUp { tile } => {
                if self.grid.plans.contains_key(&tile) || self.grid.is_paved(tile) {
                    Ok(())
                } else {
                    Err(Blocked::NothingThere)
                }
            }
            Command::Mark { tile } => {
                if self.grid.marked.contains(&tile)
                    || !self.grid.standing_on(&self.terrain, tile).is_empty()
                    || self
                        .beasts
                        .growths
                        .iter()
                        .any(|growth| growth.tile == tile && growth.kind == beasts::GrowthKind::Pine)
                {
                    Ok(())
                } else {
                    Err(Blocked::NothingThere)
                }
            }
            Command::Assign { who, job } => {
                if job.def().age > self.age {
                    Err(Blocked::NotKnownYet)
                } else if self.people.iter().any(|villager| villager.id == who) {
                    Ok(())
                } else {
                    Err(Blocked::Nobody)
                }
            }
            Command::Deed(deed) => self.check_deed(deed),
            Command::Rift { id, dealing } => self.check_dealing(id, dealing),
            Command::Widen { id } => self.check_widen(id),
            Command::Feed { id } => self.check_feed(id),
            Command::Starve { id } => self.check_starve(id),
            Command::Settle { id } => self.check_settle(id),
            Command::Watch { .. } => Ok(()),
            Command::Spare { id, .. } => self.check_spare(id),
            Command::Reassign { job, into } => {
                let from = if into { Job::Idle } else { job };

                if job.def().age > self.age {
                    Err(Blocked::NotKnownYet)
                } else if job == Job::Idle || !self.people.iter().any(|villager| villager.job == from) {
                    Err(Blocked::Nobody)
                } else {
                    Ok(())
                }
            }
        }
    }

    /// Calls off a widening or a site not yet begun; anything else is marked for the builders, or unmarked.
    fn remove_building(&mut self, id: u32) {
        let Some(building) = self.grid.buildings.get_mut(&id) else {
            return;
        };

        if let Some(site) = building.site.filter(|site| site.widening) {
            building.site = None;
            self.stock.wood += f64::from(site.delivered[0]);
            self.stock.stone += f64::from(site.delivered[1]);

            return;
        }

        let untouched = building
            .site
            .is_some_and(|site| site.progress == 0.0 && site.delivered == [0, 0]);

        if untouched {
            self.stock.flux += f64::from(building.kind.def().cost.flux);
            self.grid.remove(id);
        } else {
            building.razing = building.razing.map_or(Some(0.0), |_| None);
        }

        self.grid.refresh_orders(&self.terrain);
    }

    /// Carries out a command, or says why it cannot be.
    pub fn apply(&mut self, command: Command) -> Result<(), Blocked> {
        self.check(&command)?;

        match command {
            Command::Place { kind, area, facing } => {
                self.stock.flux -= f64::from(kind.def().cost.flux);
                self.grid
                    .build(&self.terrain, kind, area, facing, Some(Site::default()));
                self.grid.refresh_orders(&self.terrain);
            }
            Command::Remove { id } => self.remove_building(id),
            Command::Pave { surface, tile } => {
                self.grid.plans.insert(tile, Plan::Lay(surface));
                self.grid.refresh_orders(&self.terrain);
            }
            Command::TakeUp { tile } => {
                if self.grid.plans.remove(&tile).is_none() {
                    self.grid.plans.insert(tile, Plan::TakeUp);
                }

                self.grid.refresh_orders(&self.terrain);
            }
            Command::Mark { tile } => {
                let pine = self
                    .beasts
                    .growths
                    .iter_mut()
                    .find(|growth| growth.tile == tile && growth.kind == beasts::GrowthKind::Pine);

                // A sprung pine is asked down, or that is called off; anything else is marked on the ground.
                if let Some(pine) = pine {
                    pine.ordered = !pine.ordered;
                } else if !self.grid.marked.remove(&tile) {
                    self.grid.marked.insert(tile);
                }

                self.grid.refresh_orders(&self.terrain);
            }
            Command::Assign { who, job } => {
                let (mut context, people) = self.split();

                if let Some(villager) = people.iter_mut().find(|villager| villager.id == who) {
                    villager.assign(job, &mut context);
                }
            }
            Command::Deed(deed) => self.do_deed(deed),
            Command::Rift { id, dealing } => match dealing {
                Dealing::Send => self.send(id),
                Dealing::Recall => self.recall(id),
                Dealing::Pay => self.pay(id),
                Dealing::Dismiss => self.dismiss(id),
                Dealing::Anchor => self.anchor(id),
                Dealing::Close => self.close(id),
            },
            Command::Widen { id } => self.widen(id),
            Command::Feed { id } => self.feed(id),
            Command::Starve { id } => self.starve(id),
            Command::Settle { id } => self.settle(id),
            Command::Watch { tile } => self.watch(tile),
            Command::Spare { id, spared } => self.spare(id, spared),
            Command::Reassign { job, into } => {
                let (from, to) = if into { (Job::Idle, job) } else { (job, Job::Idle) };
                let (mut context, people) = self.split();
                // The least practised moves first.
                let least = people
                    .iter_mut()
                    .filter(|villager| villager.job == from)
                    .min_by(|a, b| a.experience.total_cmp(&b.experience));

                if let Some(villager) = least {
                    villager.assign(to, &mut context);
                }
            }
        }

        Ok(())
    }
}
