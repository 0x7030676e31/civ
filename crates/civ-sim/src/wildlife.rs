//! The animals of the whole endless world. Only the country about the camp and about what is being watched is
//! peopled: each stretch grows its herds from the seed when it comes near and lets them go when it is left
//! far behind. The camp has chickens and sheep of its own.
//!
//! A dead animal stays where it fell. Hunters cut its meat away; once it is stripped, or has lain too long,
//! only bones are left, and in time those go too.

use std::collections::BTreeSet;

use civ_content::{
    animal::{Sleeps, Species},
    breed::Breed,
};
use civ_core::rng::{Rng, hash_seed};
use serde::{Deserialize, Serialize};

use crate::{
    Sim, Tile,
    calendar::{self, DAY_SECONDS},
    grid::Grid,
    path::walk_cost,
    sky,
    terrain::Terrain,
    walker::Walker,
};

/// Side of a stretch of country whose animals come and go together, in tiles, and how many such stretches out
/// from a point of interest are kept alive.
const CELL: i64 = 22;
const NEAR: i64 = 2;
/// How long a body lies before only bones are left, and how long the bones lie.
const ROTS: f64 = DAY_SECONDS * 1.5;
const BONES: f64 = DAY_SECONDS;
/// How long the wild takes to make up for one that died of itself, and for one that was hunted.
const RETURNS: f64 = DAY_SECONDS * 3.0;
pub(crate) const HUNTED_RETURNS: f64 = DAY_SECONDS * 7.0;
/// The share of its meat an animal that died of age still has.
const OLD_MEAT: f64 = 0.6;
/// Nothing dens on the camp's doorstep, nor anything dangerous near it, in tiles.
const DOORSTEP: f64 = 12.0;
const DANGEROUS: f64 = 28.0;
/// Where the camp's own animals live, from where it was founded.
const COOP: (i64, i64) = (-8, 7);
const FOLD: (i64, i64) = (-13, 6);

/// What is left of an animal, or how it lives.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub enum Life {
    Alive,
    /// A body with meat still on it, and when only bones will be left of it.
    Body {
        meat: u32,
        until: f64,
    },
    /// When the bones are gone, and how long after that another takes its place.
    Bones {
        until: f64,
        returns: f64,
    },
    /// Gone until another takes its place.
    Gone {
        until: f64,
    },
}

/// What chaos has done to an animal: it neither sleeps nor flees, and it watches. It does not age either.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Mark {
    /// Which of the great beasts it is, if it is one.
    pub breed: Option<Breed>,
    /// Left alone by hunters and wardens.
    pub spared: bool,
    /// Seconds before it can do harm again.
    pub(crate) spent: f64,
    /// When it was marked, in seconds of play.
    pub(crate) since: f64,
    /// Where a great beast is making for, in place of creeping at the camp.
    pub(crate) bound: Option<Tile>,
    /// When it last left something behind, and last thought about where to go.
    pub(crate) left: f64,
    pub(crate) roved: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Animal {
    pub id: u32,
    pub species: Species,
    pub walker: Walker,
    pub life: Life,
    /// Asleep, or sitting out a storm.
    pub resting: bool,
    /// Sets its picture apart from the others'.
    pub phase: f64,
    /// The stretch of country it belongs to; none for the camp's own.
    cell: Option<(i64, i64)>,
    home: Tile,
    /// The one it keeps near.
    leader: Option<u32>,
    /// Seconds it stays frozen because a hunter is closing in.
    pub(crate) stalked: f64,
    /// Seconds before it wanders again, and seconds it is still running from something.
    rest: f64,
    fleeing: f64,
    /// Seconds lived, and how many it has in it.
    age: f64,
    lifespan: f64,
    #[serde(default)]
    pub mark: Option<Mark>,
}

impl Animal {
    pub fn is_alive(&self) -> bool {
        self.life == Life::Alive
    }

    /// Whether it is one of the camp's own, which belong to no stretch of country.
    pub fn is_kept(&self) -> bool {
        self.cell.is_none() && self.mark.is_none()
    }

    /// Chaos takes hold of it. It leaves its herd and its stretch of country, and is never forgotten.
    pub(crate) fn take_mark(&mut self, breed: Option<Breed>, now: f64) {
        self.mark = Some(Mark {
            breed,
            spared: breed.is_some_and(|breed| breed.def().spared),
            spent: 0.0,
            since: now,
            bound: None,
            left: now,
            roved: f64::MIN,
        });
        self.cell = None;
        self.leader = None;
        self.resting = false;
        self.walker.stop();
    }

    /// A marked beast brought down is stripped of its Flux on the spot, which leaves bones.
    pub(crate) fn slay(&mut self, now: f64) {
        self.walker.stop();
        self.stalked = 0.0;
        self.life = Life::Bones {
            until: now + BONES,
            returns: HUNTED_RETURNS,
        };
    }

    /// The meat on its body, if it is a body.
    pub fn meat(&self) -> u32 {
        match self.life {
            Life::Body { meat, .. } => meat,
            Life::Alive | Life::Bones { .. } | Life::Gone { .. } => 0,
        }
    }

    /// Falls where it stands, with a share of its meat.
    pub(crate) fn die(&mut self, now: f64, share: f64) {
        let meat = civ_core::js::round(f64::from(self.species.def().meat) * share).max(1.0) as u32;

        self.life = Life::Body {
            meat,
            until: now + ROTS,
        };
        self.walker.stop();
        self.resting = false;
        self.stalked = 0.0;
    }

    /// Cuts up to so much meat off its body. One stripped bare is bones.
    pub(crate) fn strip(&mut self, most: u32, now: f64) -> u32 {
        let Life::Body { meat, until } = self.life else {
            return 0;
        };
        let taken = meat.min(most);

        self.life = if taken == meat {
            Life::Bones {
                until: now + BONES,
                returns: HUNTED_RETURNS,
            }
        } else {
            Life::Body {
                meat: meat - taken,
                until,
            }
        };

        taken
    }

    /// Time passing for what is left of it, and for its years.
    fn pass(&mut self, now: f64, seconds: f64) {
        match self.life {
            Life::Alive if self.mark.is_some() => {}
            Life::Alive => {
                self.age += seconds;

                if self.age > self.lifespan {
                    self.die(now, OLD_MEAT);
                }
            }
            Life::Body { until, .. } if until <= now => {
                self.life = Life::Bones {
                    until: now + BONES,
                    returns: RETURNS,
                };
            }
            Life::Bones { until, returns } if until <= now => {
                self.life = Life::Gone { until: now + returns };
            }
            Life::Gone { until } if until <= now => {
                let speed = self.species.def().speed;

                self.life = Life::Alive;
                self.age = 0.0;
                self.walker = Walker::new(self.home, speed);
            }
            Life::Body { .. } | Life::Bones { .. } | Life::Gone { .. } => {}
        }
    }
}

/// What an animal knows of the world as it decides what to do.
struct Around<'a> {
    camp: Tile,
    grid: &'a Grid,
    terrain: &'a Terrain,
    people: Vec<Tile>,
    hour: f64,
    night: bool,
    twilight: bool,
    storm: bool,
    pace: (f64, f64),
    elapsed: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct Wildlife {
    pub animals: Vec<Animal>,
    /// The stretches of country that have been peopled.
    cells: BTreeSet<(i64, i64)>,
    /// Where the player is looking, whose country is peopled too.
    watched: Option<Tile>,
    next_id: u32,
    /// The animals' own luck, so that where the player looks does not change what befalls the village.
    rng: Rng,
}

impl Default for Wildlife {
    fn default() -> Self {
        Self {
            animals: Vec::new(),
            cells: BTreeSet::new(),
            watched: None,
            next_id: 1,
            rng: Rng::new(0xa21),
        }
    }
}

fn cell_of(tile: Tile) -> (i64, i64) {
    (tile.x.div_euclid(CELL), tile.y.div_euclid(CELL))
}

fn apart(a: Tile, b: Tile) -> f64 {
    libm::hypot((a.x - b.x) as f64, (a.y - b.y) as f64)
}

impl Wildlife {
    /// The cell nearest a point that has not been peopled, within reach of it.
    fn unpeopled(&self, about: Tile) -> Option<(i64, i64)> {
        let (column, row) = cell_of(about);

        (0..=NEAR)
            .flat_map(|reach| {
                (-reach..=reach).flat_map(move |dy| (-reach..=reach).map(move |dx| (column + dx, row + dy)))
            })
            .find(|cell| !self.cells.contains(cell))
    }
}

impl Sim {
    /// An animal there is still something of, living or dead.
    pub fn animal(&self, id: u32) -> Option<&Animal> {
        self.wild
            .animals
            .iter()
            .find(|animal| animal.id == id && !matches!(animal.life, Life::Gone { .. }))
    }

    /// Moves the player's attention, whose country comes to life.
    pub(crate) fn watch(&mut self, tile: Tile) {
        self.wild.watched = Some(tile);
    }

    /// Whether animals can be on a tile at all.
    fn open_to(&self, tile: Tile) -> bool {
        walk_cost(&self.grid, &self.terrain)(tile).is_some()
    }

    /// Gathers a herd about a home, the first of it leading.
    fn herd(&mut self, species: Species, home: Tile, count: i64, cell: Option<(i64, i64)>, rng: &mut Rng) {
        let def = species.def();
        let mut leader = None;
        let mut placed = 0;

        for _ in 0..count * 4 {
            if placed == count {
                break;
            }

            let at = home.moved(rng.int(-2, 2), rng.int(-2, 2));

            if !self.open_to(at) {
                continue;
            }

            let id = self.wild.next_id;
            let lifespan = def.days * DAY_SECONDS * rng.range(0.6, 1.0);
            let mut walker = Walker::new(at, def.speed);

            walker.look_at(walker.x + rng.range(-1.0, 1.0), walker.y);
            self.wild.next_id += 1;
            self.wild.animals.push(Animal {
                id,
                species,
                walker,
                life: Life::Alive,
                resting: false,
                phase: rng.range(0.0, 8.0),
                cell,
                home,
                leader,
                stalked: 0.0,
                rest: rng.range(0.0, 4.0),
                fleeing: 0.0,
                age: lifespan * rng.range(0.0, 0.85),
                lifespan,
                mark: None,
            });
            leader = leader.or(Some(id));
            placed += 1;
        }
    }

    /// Grows the herds of one stretch of country, the same every time for a seed.
    fn people_cell(&mut self, (column, row): (i64, i64)) {
        self.wild.cells.insert((column, row));

        let mut rng = Rng::new(hash_seed(&format!("{}:{column},{row}", self.seed)));
        let herds = if rng.chance(0.2) {
            0
        } else if rng.chance(0.65) {
            1
        } else {
            2
        };

        for _ in 0..herds {
            for _ in 0..5 {
                let home = Tile::new(
                    column * CELL + rng.int(2, CELL - 3),
                    row * CELL + rng.int(2, CELL - 3),
                );
                let kinds = Species::found_in(self.terrain.world.biome_at(home.x, home.y));
                let Some(&species) = rng.pick(kinds) else {
                    continue;
                };
                let camp = apart(home, self.site);
                let fierce = matches!(species, Species::Wolf | Species::Mammoth);

                if camp < DOORSTEP || (camp < DANGEROUS && fierce) {
                    continue;
                }

                let (fewest, most) = species.def().herd;
                let count = rng.int(fewest, most);

                self.herd(species, home, count, Some((column, row)), &mut rng);

                break;
            }
        }
    }

    /// Brings a great beast into being at a spot.
    pub(crate) fn summon(&mut self, species: Species, at: Tile, breed: Breed) -> u32 {
        let id = self.wild.next_id;
        let mut animal = Animal {
            id,
            species,
            walker: Walker::new(at, species.def().speed),
            life: Life::Alive,
            resting: false,
            phase: self.wild.rng.range(0.0, 8.0),
            cell: None,
            home: at,
            leader: None,
            stalked: 0.0,
            rest: 0.0,
            fleeing: 0.0,
            age: 0.0,
            lifespan: f64::MAX,
            mark: None,
        };

        animal.take_mark(Some(breed), self.elapsed);
        self.wild.next_id += 1;
        self.wild.animals.push(animal);

        id
    }

    /// Gives the camp its own animals and peoples the country about it. For a founding, and for saves from
    /// before there were animals.
    pub(crate) fn settle_animals(&mut self) {
        let mut rng = Rng::new(hash_seed(&self.seed) ^ 0xa21);

        self.wild.rng = Rng::new(hash_seed(&self.seed) ^ 0x1a21);
        let coop = self.site.moved(COOP.0, COOP.1);
        let fold = self.site.moved(FOLD.0, FOLD.1);

        self.herd(Species::Chicken, coop, 5, None, &mut rng);
        self.herd(Species::Sheep, fold, 5, None, &mut rng);

        while let Some(cell) = self.wild.unpeopled(self.site) {
            self.people_cell(cell);
        }
    }

    /// Peoples new country as it comes near and forgets what has been left far behind.
    fn spread(&mut self) {
        let focus = self.wild.watched.unwrap_or(self.site);
        let next = self
            .wild
            .unpeopled(focus)
            .or_else(|| self.wild.unpeopled(self.site));

        let Some(cell) = next else {
            return;
        };

        self.people_cell(cell);

        let site = self.site;
        let far = |cell: (i64, i64), point: Tile| {
            let (column, row) = cell_of(point);

            (cell.0 - column).abs().max((cell.1 - row).abs()) > NEAR + 1
        };

        self.wild
            .cells
            .retain(|&cell| !far(cell, focus) || !far(cell, site));

        let cells = &self.wild.cells;

        self.wild
            .animals
            .retain(|animal| animal.cell.is_none_or(|cell| cells.contains(&cell)));
    }

    /// Lets every animal live a step.
    pub(crate) fn run_wild(&mut self, seconds: f64) {
        self.spread();

        let hour = calendar::hour(self.elapsed);
        let (rise, set) = sky::sun(self.season());
        let night = self.is_night();
        let around = Around {
            camp: self.site,
            grid: &self.grid,
            terrain: &self.terrain,
            people: self
                .people
                .iter()
                .filter(|villager| villager.indoors.is_none())
                .map(|villager| villager.walker.tile())
                .collect(),
            hour,
            night,
            twilight: (hour - rise).abs() < 1.0 || (hour - set).abs() < 1.0,
            storm: self.sky.is_storm(),
            pace: self.sky.pace(night),
            elapsed: self.elapsed,
        };
        // Where each herd's leader stands, for the others to keep near.
        let leaders: Vec<(u32, Tile)> = self
            .wild
            .animals
            .iter()
            .filter(|animal| animal.leader.is_none() && animal.is_alive())
            .map(|animal| (animal.id, animal.walker.tile()))
            .collect();

        // What chaos had touched does not come back.
        self.wild
            .animals
            .retain(|animal| animal.mark.is_none() || !matches!(animal.life, Life::Gone { .. }));

        for animal in &mut self.wild.animals {
            // A body is gone sooner if something is built over it.
            if matches!(animal.life, Life::Body { .. } | Life::Bones { .. })
                && around.grid.building_at(animal.walker.tile()).is_some()
            {
                animal.life = Life::Gone {
                    until: around.elapsed + RETURNS,
                };
            }

            animal.pass(around.elapsed, seconds);

            if animal.is_alive() {
                let leader = animal.leader.and_then(|id| {
                    leaders
                        .binary_search_by_key(&id, |&(held, _)| held)
                        .ok()
                        .map(|at| leaders[at].1)
                });

                animal.live(&around, leader, &mut self.wild.rng, seconds);
            }
        }
    }
}

impl Animal {
    /// Whether this is an hour it sleeps through.
    fn drowsy(&self, around: &Around<'_>) -> bool {
        match self.species.def().sleeps {
            Sleeps::Night => around.night,
            Sleeps::Day => !around.night && !around.twilight,
            Sleeps::Between(from, to) => {
                // No two of them nod off at quite the same minute.
                let own = around.hour + (self.phase.fract() - 0.5) * 0.8;

                own >= from && own < to
            }
        }
    }

    /// Heads for a tile near another, preferring the country it likes. Says whether it found a way.
    fn wander(&mut self, around: &Around<'_>, near: Tile, reach: i64, budget: usize, rng: &mut Rng) -> bool {
        let def = self.species.def();
        let mut target = near;

        for _ in 0..4 {
            target = near.moved(rng.int(-reach, reach), rng.int(-reach, reach));

            if def
                .habitat
                .contains(&around.terrain.world.biome_at(target.x, target.y))
            {
                break;
            }
        }

        // A short search: animals give up rather than take long detours.
        if def.large {
            self.walker
                .go_to_as_large(around.grid, around.terrain, target, budget)
        } else {
            self.walker.go_to(around.grid, around.terrain, target, budget)
        }
    }

    /// Marked beasts stand stock still and stare, then move in sudden starts.
    fn brood(&mut self, around: &Around<'_>, rng: &mut Rng, seconds: f64) {
        let Some(mut mark) = self.mark else {
            return;
        };

        mark.spent = (mark.spent - seconds).max(0.0);
        self.mark = Some(mark);
        self.walker.footing = 1.5;
        self.walker.update(around.grid, around.terrain, seconds);

        if self.walker.is_moving() {
            return;
        }

        let here = self.walker.tile();
        let person = around
            .people
            .iter()
            .copied()
            .min_by(|&a, &b| apart(a, here).total_cmp(&apart(b, here)));
        let watched = person
            .filter(|&person| apart(person, here) < 14.0)
            .unwrap_or(around.camp);
        let (x, _) = crate::walker::middle_of(watched);
        let y = self.walker.y;

        if watched.x != here.x {
            self.walker.look_at(x, y);
        }

        self.rest -= seconds;

        if self.rest > 0.0 {
            return;
        }

        self.rest = rng.range(4.0, 11.0);

        // The great ones have ways of their own and go after nobody.
        let savage = matches!(self.species, Species::Wolf | Species::Boar | Species::Mammoth);
        let prey = person.filter(|&person| mark.breed.is_none() && savage && apart(person, here) < 7.0);
        // Otherwise it creeps towards the settlement, a few steps at a time.
        let goal = prey.or(mark.bound).unwrap_or(around.camp);
        let stride = match (prey, mark.bound) {
            (Some(_), _) => 1.0,
            (None, Some(_)) => 0.5,
            (None, None) => rng.range(0.1, 0.3),
        };
        let towards = here.moved(
            ((goal.x - here.x) as f64 * stride) as i64,
            ((goal.y - here.y) as f64 * stride) as i64,
        );

        self.wander(around, towards, if prey.is_some() { 0 } else { 2 }, 300, rng);
    }

    fn live(&mut self, around: &Around<'_>, leader: Option<Tile>, rng: &mut Rng, seconds: f64) {
        let def = self.species.def();

        if self.stalked > 0.0 {
            self.stalked -= seconds;
            self.walker.stop();

            return;
        }

        if self.mark.is_some() {
            self.resting = false;
            self.brood(around, rng, seconds);

            return;
        }

        let here = self.walker.tile();
        let threat = (def.shy > 0.0)
            .then(|| {
                around
                    .people
                    .iter()
                    .copied()
                    .filter(|&person| apart(person, here) < def.shy)
                    .min_by(|&a, &b| apart(a, here).total_cmp(&apart(b, here)))
            })
            .flatten();

        self.fleeing = (self.fleeing - seconds).max(0.0);
        self.resting = threat.is_none() && self.fleeing <= 0.0 && (around.storm || self.drowsy(around));

        if self.resting {
            self.walker.stop();

            return;
        }

        // A hare covers ground while airborne and barely moves while gathering itself.
        let stride = match self.species {
            Species::Hare if (2..=5).contains(&(((around.elapsed + self.phase) * 12.0) as i64 % 8)) => 1.8,
            Species::Hare => 0.2,
            _ => 1.0,
        };
        let ground = if around.grid.is_paved(here) {
            around.pace.1
        } else {
            around.pace.0
        };
        let hurry = if self.fleeing > 0.0 { 1.7 } else { 1.0 };

        self.walker.footing = ground * hurry * stride;

        if let Some(threat) = threat.filter(|_| self.fleeing <= 0.0) {
            self.fleeing = 2.5;

            let away = here.moved((here.x - threat.x) * 2, (here.y - threat.y) * 2);

            self.wander(around, away, 2, 200, rng);
        }

        self.walker.update(around.grid, around.terrain, seconds);

        if self.walker.is_moving() {
            return;
        }

        self.rest -= seconds;

        if self.rest > 0.0 {
            return;
        }

        // After dark wolves range much further and waste less time.
        let prowling = self.species == Species::Wolf && around.night;
        let found = if let Some(leader) = leader {
            self.wander(around, leader, def.keeps, 220, rng)
        } else {
            let roam = if prowling { def.roam * 2 } else { def.roam };

            self.wander(around, self.home, roam, 260, rng)
        };
        // With nowhere to go it stays put a while: looking again at once would only find the same.
        let (least, most) = match (found, prowling) {
            (false, _) => (2.0, 5.0),
            (true, true) => (0.5, 1.5),
            (true, false) => (2.0, 7.0),
        };

        self.rest = rng.range(least, most);
    }
}
