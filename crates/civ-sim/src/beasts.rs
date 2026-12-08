//! Chaos gets into the animals. Nothing says so: the first sign is one of them standing too still, in the
//! wrong place, looking the wrong way. Some of those are great beasts, with ways of their own.

use civ_content::{animal::Species, breed::Breed};
use serde::{Deserialize, Serialize};

use crate::{
    Blocked, Sim, Tile,
    calendar::DAY_SECONDS,
    fire::flammable,
    path::walk_cost,
    rifts::RiftKind,
    tiles::Area,
    wildlife::{Animal, Life, Mark},
};

/// The first one turns up by this time, whatever happens, and another may about once a day.
const FIRST_AFTER: f64 = DAY_SECONDS * 3.2;
const EVERY: f64 = DAY_SECONDS;
/// The first of the great beasts comes no sooner than this, and others some days apart.
const FIRST_GREAT: f64 = DAY_SECONDS * 5.5;
const GREAT_APART: (f64, f64) = (2.0, 3.5);
/// How often a great beast thinks again about where it is going, and how far out a leaving one has to get
/// before it is gone.
const ROVE: f64 = DAY_SECONDS * 0.15;
const GONE: f64 = 38.0;
/// How often a marked beast leaves its heat behind, and how much.
const SCARS: f64 = 30.0;
const SCAR: f64 = 0.03;
/// The chance that eating lantern fruit brings the voices.
pub(crate) const VOICES: f64 = 0.12;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub enum GrowthKind {
    Moss,
    Pine,
    Fruit,
}

impl GrowthKind {
    /// How often one is left, how many gatherings it holds, how many days it lasts and the most lying about.
    const fn leavings(self) -> (f64, u8, f64, usize) {
        match self {
            GrowthKind::Moss => (DAY_SECONDS * 0.18, 3, 2.0, 6),
            GrowthKind::Pine => (DAY_SECONDS * 0.14, 2, 6.0, 14),
            GrowthKind::Fruit => (DAY_SECONDS * 0.3, 1, 1.5, 5),
        }
    }
}

/// Something left lying or growing where a great beast has been.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Growth {
    pub kind: GrowthKind,
    pub tile: Tile,
    /// Gatherings left in it.
    pub left: u8,
    until: f64,
    /// A sprung pine that has been asked to come down.
    pub ordered: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct Beasts {
    /// Whether one has ever turned.
    seen: bool,
    /// When the next of the great beasts is due.
    due: f64,
    wait: f64,
    scarring: f64,
    pub growths: Vec<Growth>,
}

impl Default for Beasts {
    fn default() -> Self {
        Self {
            seen: false,
            due: FIRST_GREAT,
            wait: EVERY,
            scarring: 0.0,
            growths: Vec::new(),
        }
    }
}

fn apart(a: Tile, b: Tile) -> f64 {
    libm::hypot((a.x - b.x) as f64, (a.y - b.y) as f64)
}

impl Sim {
    /// The marked beasts alive in the world.
    pub fn marked(&self) -> impl Iterator<Item = (&Animal, &Mark)> {
        self.wild
            .animals
            .iter()
            .filter(|animal| animal.is_alive())
            .filter_map(|animal| Some((animal, animal.mark.as_ref()?)))
    }

    /// A marked beast by its number.
    pub fn beast(&self, id: u32) -> Option<(&Animal, &Mark)> {
        self.marked().find(|(animal, _)| animal.id == id)
    }

    /// The Flux a marked beast gives up to whoever brings it down.
    pub fn flux_in(species: Species, breed: Option<Breed>) -> u32 {
        match (breed, species) {
            (Some(breed), _) => breed.def().flux.div_ceil(2),
            (None, Species::Mammoth) => 4,
            (None, Species::Hare) => 1,
            (None, _) => 2,
        }
    }

    /// How many marked beasts are within a distance of the camp, in tiles.
    pub(crate) fn beasts_near(&self, reach: f64) -> usize {
        self.marked()
            .filter(|(animal, _)| apart(animal.walker.tile(), self.site) < reach)
            .count()
    }

    /// Whether the old oak is near enough to steady the village.
    pub(crate) fn oak_near(&self) -> bool {
        self.marked().any(|(animal, mark)| {
            mark.breed == Some(Breed::OldOak) && apart(animal.walker.tile(), self.site) < 24.0
        })
    }

    /// Chaos takes hold of a wild animal. Says whether it could.
    pub fn mark_animal(&mut self, id: u32) -> bool {
        let Some(animal) = self.wild.animals.iter_mut().find(|animal| animal.id == id) else {
            return false;
        };

        if !animal.is_alive() || animal.mark.is_some() || animal.species == Species::Chicken {
            return false;
        }

        animal.take_mark(None, self.elapsed);

        true
    }

    /// The wild animal nearest a place changes, if there is one near enough.
    pub(crate) fn turn_nearest(&mut self, at: Tile) -> bool {
        let found = self
            .wild
            .animals
            .iter()
            .filter(|animal| animal.is_alive() && animal.mark.is_none() && animal.species != Species::Chicken)
            .map(|animal| (apart(animal.walker.tile(), at), animal.id))
            .filter(|&(away, _)| away < 40.0)
            .min_by(|a, b| a.0.total_cmp(&b.0));

        found.is_some_and(|(_, id)| self.mark_animal(id))
    }

    /// An animal out of the way, but not out of reach, changes: near something broken out, if anything is.
    fn turn(&mut self) -> bool {
        let outbreaks: Vec<Tile> = self.loose().map(|rift| rift.tile).collect();
        let (near, from, to) = match self.rng.pick(&outbreaks) {
            Some(&tile) => (tile, 0.0, 18.0),
            None => (self.site, 13.0, 40.0),
        };
        let options: Vec<(u32, Species)> = self
            .wild
            .animals
            .iter()
            .filter(|animal| {
                let away = apart(animal.walker.tile(), near);

                animal.is_alive()
                    && animal.mark.is_none()
                    && animal.species != Species::Chicken
                    && (from..=to).contains(&away)
            })
            .map(|animal| (animal.id, animal.species))
            .collect();
        let Some(&(id, species)) = self.rng.pick(&options) else {
            return false;
        };
        let breeds: Vec<Breed> = Breed::ALL
            .into_iter()
            .filter(|breed| breed.def().species == species)
            .collect();
        // The biggest and the gentlest do not stay mere animals for long.
        let breed = (!breeds.is_empty() && self.rng.chance(0.5))
            .then(|| self.rng.pick(&breeds).copied())
            .flatten();
        let now = self.elapsed;

        if let Some(animal) = self.wild.animals.iter_mut().find(|animal| animal.id == id) {
            animal.take_mark(breed, now);
        }

        true
    }

    /// Brings one of the great beasts in from the wild. Nothing is said of it.
    pub fn arrive(&mut self, breed: Breed, at: Option<Tile>) -> Option<u32> {
        let species = breed.def().species;
        let tile = match at {
            Some(tile) => Some(tile),
            None => (0..12).find_map(|_| {
                self.spot_near(self.site, 22.0, 30.0)
                    .filter(|&tile| walk_cost(&self.grid, &self.terrain)(tile).is_some())
            }),
        }?;

        self.beasts.due = self.elapsed + DAY_SECONDS * self.rng.range(GREAT_APART.0, GREAT_APART.1);
        self.beasts.seen = true;

        Some(self.summon(species, tile, breed))
    }

    /// Lets chaos turn more of the animals, and brings the great ones.
    fn breed_beasts(&mut self, seconds: f64) {
        if !self.beasts.seen && self.elapsed > FIRST_AFTER {
            self.beasts.seen = self.turn();
        }

        self.beasts.wait -= seconds;

        if self.beasts.wait <= 0.0 {
            self.beasts.wait = EVERY * self.rng.range(0.7, 1.3);

            let level = self.chaos.level;
            let most = 1 + (level / 45.0) as usize;
            let turned = self.marked().filter(|(_, mark)| mark.breed.is_none()).count();

            if self.beasts.seen && turned < most && self.rng.chance((level - 25.0) / 130.0) {
                self.turn();
            }
        }

        if self.elapsed >= self.beasts.due
            && !self.marked().any(|(_, mark)| mark.breed.is_some())
            && let Some(&breed) = self.rng.pick(&Breed::ALL)
        {
            self.arrive(breed, None);
        }
    }

    pub(crate) fn run_beasts(&mut self, seconds: f64) {
        self.breed_beasts(seconds);
        self.beasts.scarring += seconds;

        let scars = self.beasts.scarring > SCARS;

        if scars {
            self.beasts.scarring = 0.0;
        }

        let marked: Vec<u32> = self.marked().map(|(animal, _)| animal.id).collect();

        for id in marked {
            let Some((animal, mark)) = self.beast(id) else {
                continue;
            };
            let (here, species, breed, spent) =
                (animal.walker.tile(), animal.species, mark.breed, mark.spent);

            if scars {
                self.scar(here, SCAR);
            }

            match breed {
                Some(breed) => self.behave(id, breed),
                None if !self.in_grace() && spent <= 0.0 => self.harm(id, species, here),
                None => {}
            }
        }

        self.release_lured();
        self.clear_growths();
    }

    fn mark_of(&mut self, id: u32) -> Option<&mut Mark> {
        self.wild
            .animals
            .iter_mut()
            .find(|animal| animal.id == id)?
            .mark
            .as_mut()
    }

    /// Leaves a beast unable to do harm for a while.
    fn spend(&mut self, id: u32, seconds: f64) {
        if let Some(mark) = self.mark_of(id) {
            mark.spent = seconds;
        }
    }

    /// What a marked beast does when it gets among people or crops.
    fn harm(&mut self, id: u32, species: Species, here: Tile) {
        // The savage go for people; the rest trample.
        if matches!(species, Species::Wolf | Species::Boar | Species::Mammoth) {
            let bold = self.is_night() || self.chaos.level > 50.0;
            let victim = self.people.iter().position(|villager| {
                villager.indoors.is_none() && apart(villager.walker.tile(), here) <= 1.5
            });
            let Some(victim) = victim.filter(|_| bold) else {
                return;
            };

            self.spend(id, DAY_SECONDS * 1.2);

            // Those who keep order see it coming, and so does anyone out hunting it.
            if !self.people[victim].job.faces_beasts() {
                let name = species.def().name;

                self.injure(victim, &format!("was set upon by a {name} that was not right"));
            }

            return;
        }

        let plot = self.grid.buildings.values_mut().find(|building| {
            building.stands()
                && apart(Tile::new(building.area.x, building.area.y), here) < 4.0
                && building
                    .crop
                    .is_some_and(|crop| crop.growth + f64::from(crop.loads) > 0.3)
        });

        if let Some(crop) = plot.and_then(|plot| plot.crop.as_mut()) {
            crop.growth = 0.0;
            crop.loads = 0;
            // Having done its work it drifts off, and is a while in coming back.
            self.spend(id, DAY_SECONDS * 2.0);
            self.tell(
                "A wheat plot has been trampled flat in a perfect circle.".to_owned(),
                true,
            );
        }
    }

    /// A tile some way from the camp.
    fn about_camp(&mut self, from: f64, to: f64) -> Tile {
        let angle = self.rng.range(0.0, std::f64::consts::TAU);
        let reach = self.rng.range(from, to);

        self.site.moved(
            libm::floor(libm::cos(angle) * reach + 0.5) as i64,
            libm::floor(libm::sin(angle) * reach + 0.5) as i64,
        )
    }

    /// Where a great beast would be next, by its kind and the hour.
    fn rove(&mut self, id: u32, breed: Breed) {
        let Some((animal, mark)) = self.beast(id) else {
            return;
        };
        let (here, since, bound) = (animal.walker.tile(), mark.since, mark.bound);
        let site = self.site;
        let next = if self.elapsed - since > breed.def().stays * DAY_SECONDS {
            let scale = 60.0 / apart(here, site).max(1.0);

            site.moved(
                ((here.x - site.x) as f64 * scale) as i64,
                ((here.y - site.y) as f64 * scale) as i64,
            )
        } else {
            match breed {
                Breed::Mossback => self.about_camp(2.0, 8.0),
                Breed::PineRidge => self.about_camp(6.0, 12.0),
                // The old oak picks its ground once and keeps to it.
                Breed::OldOak => match bound.filter(|&held| apart(held, site) < 14.0) {
                    Some(held) => held,
                    None => self.about_camp(8.0, 11.0),
                },
                Breed::BurningStag => {
                    let targets: Vec<Tile> = self
                        .grid
                        .buildings
                        .values()
                        .filter(|building| flammable(building))
                        .map(|building| Tile::new(building.area.x, building.area.y))
                        .collect();

                    match self.rng.pick(&targets).copied().filter(|_| self.is_night()) {
                        Some(target) => target,
                        None => self.about_camp(13.0, 18.0),
                    }
                }
                Breed::WispStag if self.people.iter().any(|villager| villager.lured == Some(id)) => {
                    self.about_camp(24.0, 30.0)
                }
                Breed::WispStag => self.about_camp(6.0, 13.0),
                Breed::LanternStag => self.about_camp(5.0, 11.0),
            }
        };

        if let Some(mark) = self.mark_of(id) {
            mark.bound = Some(next);
        }
    }

    /// What each of the great ones does.
    fn behave(&mut self, id: u32, breed: Breed) {
        let Some((animal, mark)) = self.beast(id) else {
            return;
        };
        let (here, moving, stalked) = (
            animal.walker.tile(),
            animal.walker.is_moving(),
            animal.stalked > 0.0,
        );
        let (since, roved, spent, spared) = (mark.since, mark.roved, mark.spent, mark.spared);
        let age = self.elapsed - since;
        let stays = breed.def().stays;

        if age > stays * DAY_SECONDS && (apart(here, self.site) > GONE || age > (stays + 1.0) * DAY_SECONDS) {
            self.wild.animals.retain(|animal| animal.id != id);

            return;
        }

        if self.elapsed - roved >= ROVE {
            let now = self.elapsed;

            if let Some(mark) = self.mark_of(id) {
                mark.roved = now;
            }

            self.rove(id, breed);
        }

        if stalked {
            return;
        }

        let harmful = !self.in_grace();
        let ready = harmful && spent <= 0.0;

        match breed {
            Breed::Mossback => {
                self.leave(id, GrowthKind::Moss, here);

                if ready {
                    self.overgrow(id, here);
                }
            }
            Breed::PineRidge if !moving => self.leave(id, GrowthKind::Pine, here),
            Breed::LanternStag => self.leave(id, GrowthKind::Fruit, here),
            Breed::OldOak if spared => self.daunt(here),
            Breed::BurningStag if ready && self.is_night() => self.kindle(id, here),
            Breed::WispStag if ready && self.is_night() => self.lure(id, here),
            Breed::PineRidge | Breed::OldOak | Breed::BurningStag | Breed::WispStag => {}
        }
    }

    /// Leaves something where a beast stands, if it is time and there is room.
    fn leave(&mut self, id: u32, kind: GrowthKind, here: Tile) {
        let (every, _, _, most) = kind.leavings();
        let now = self.elapsed;
        let Some((_, mark)) = self.beast(id) else {
            return;
        };

        if now - mark.left < every {
            return;
        }

        let tile = here.moved(self.rng.int(-2, 2), self.rng.int(-1, 2));
        let lying = self.beasts.growths.iter().filter(|g| g.kind == kind).count();

        if lying >= most || !self.takes_growth(tile) {
            return;
        }

        if let Some(mark) = self.mark_of(id) {
            mark.left = now;
        }

        self.sprout(kind, tile);
    }

    fn takes_growth(&self, tile: Tile) -> bool {
        let ground = self.terrain.at(tile);
        let open = self
            .grid
            .building_at(tile)
            .is_none_or(|building| building.crop.is_some());

        !ground.water && !ground.steep && open && !self.beasts.growths.iter().any(|g| g.tile == tile)
    }

    /// Puts something down on a tile, with whatever that does to what is there.
    pub fn sprout(&mut self, kind: GrowthKind, tile: Tile) {
        let (_, left, days, _) = kind.leavings();

        self.beasts.growths.push(Growth {
            kind,
            tile,
            left,
            until: self.elapsed + DAY_SECONDS * days,
            ordered: false,
        });

        if kind != GrowthKind::Pine || self.in_grace() {
            return;
        }

        // Stone holds against the roots.
        if self.grid.roads.get(&tile).is_some_and(|&grade| grade < 3) {
            self.grid.roads.remove(&tile);
            self.grid.forget();
            self.tell("A pine has pushed up through the path.".to_owned(), true);
        }

        let field = self
            .grid
            .building_at(tile)
            .map(|building| building.id)
            .and_then(|id| self.grid.buildings.get_mut(&id))
            .and_then(|building| building.crop.as_mut())
            .filter(|crop| crop.growth > 0.0 || crop.loads > 0);

        if let Some(crop) = field {
            crop.growth = 0.0;
            crop.loads = 0;
            self.tell("Pines have sprung up through a field.".to_owned(), true);
        }
    }

    fn overgrow(&mut self, id: u32, here: Tile) {
        let until = self.elapsed + DAY_SECONDS * 0.35;
        let brushed = self.grid.buildings.values_mut().find(|building| {
            building.site.is_none()
                && building.stilled <= until - DAY_SECONDS * 0.35
                && building.kind != civ_content::building::BuildingKind::Campfire
                && !crate::districts::is_scenery(building.kind)
                && Area::one(here).gap(building.area) <= 1.0
        });

        if let Some(building) = brushed {
            building.stilled = until;

            let name = building.kind.def().name;

            self.spend(id, DAY_SECONDS * 0.25);
            self.tell(format!("The {name} is overgrown and stands idle."), true);
        }
    }

    /// Nobody keeps their nerve close to the old oak.
    fn daunt(&mut self, here: Tile) {
        let near: Vec<usize> = (0..self.people.len())
            .filter(|&index| {
                let villager = &self.people[index];

                villager.indoors.is_none()
                    && villager.hurt <= 0.0
                    && villager.mission.is_none()
                    && villager.sulking <= 0.0
                    && apart(villager.walker.tile(), here) <= 2.2
            })
            .collect();

        for index in near {
            self.sulk(index, 25.0);
            self.people[index].activity = "Backing away from the old oak";
        }
    }

    fn kindle(&mut self, id: u32, here: Tile) {
        let near = self
            .grid
            .buildings
            .values()
            .find(|building| flammable(building) && Area::one(here).gap(building.area) <= 2.0)
            .map(|building| building.id);

        if let Some(near) = near {
            if self.rng.chance(0.5) {
                self.ignite(near);
            }

            self.spend(id, DAY_SECONDS * 0.2);
        }
    }

    fn lure(&mut self, id: u32, here: Tile) {
        let follower = (0..self.people.len()).find(|&index| {
            let villager = &self.people[index];

            villager.indoors.is_none()
                && villager.hurt <= 0.0
                && villager.load.is_none()
                && villager.mission.is_none()
                && villager.lured.is_none()
                && !villager.job.faces_beasts()
                && apart(villager.walker.tile(), here) <= 8.0
        });
        let Some(index) = follower else {
            return;
        };
        let name = self.people[index].name;

        {
            let (mut context, people) = self.split();

            people[index].follow_lights(&mut context, id);
        }

        if let Some(mark) = self.mark_of(id) {
            mark.spent = DAY_SECONDS * 0.9;
            mark.roved = f64::MIN;
        }

        self.tell(format!("{name} has wandered off after some lights."), true);
    }

    /// Lets go of those who followed the lights, once day breaks or the lights are gone.
    fn release_lured(&mut self) {
        let night = self.is_night();

        for index in 0..self.people.len() {
            let Some(id) = self.people[index].lured else {
                continue;
            };

            if night && self.people[index].hurt <= 0.0 && self.beast(id).is_some() {
                continue;
            }

            let name = self.people[index].name;
            let here = self.people[index].walker.tile();

            self.people[index].come_to();

            // Some come back at daybreak having seen an old place.
            let seen = (!night && self.rng.chance(0.5))
                .then(|| self.glimpse(here))
                .flatten();

            match seen {
                Some(place) => {
                    let (found, at) = (place.kind.def().name, self.whereabouts(place.tile));

                    self.tell(format!("{name} is back, having seen a {found} {at}."), false);
                }
                None => self.tell(format!("{name} is back, remembering nothing."), false),
            }
        }
    }

    /// Clears away what has had its time or been built over.
    fn clear_growths(&mut self) {
        let now = self.elapsed;
        let grid = &self.grid;

        self.beasts.growths.retain(|growth| {
            let open = grid
                .building_at(growth.tile)
                .is_none_or(|building| building.crop.is_some());

            growth.until > now && open
        });
    }

    pub(crate) fn check_spare(&self, id: u32) -> Result<(), Blocked> {
        self.beast(id).map(|_| ()).ok_or(Blocked::NothingThere)
    }

    /// Calls hunters and wardens off a beast, or sets them on it.
    pub(crate) fn spare(&mut self, id: u32, spared: bool) {
        if let Some(animal) = self.wild.animals.iter_mut().find(|animal| animal.id == id) {
            if let Some(mark) = &mut animal.mark {
                mark.spared = spared;
            }

            if spared {
                animal.stalked = 0.0;
            }
        }
    }

    /// What comes of a marked beast having been brought down by somebody.
    pub(crate) fn slain(&mut self, who: u32, id: u32) {
        let Some(animal) = self.wild.animals.iter().find(|animal| animal.id == id) else {
            return;
        };
        let species = animal.species;
        let breed = animal.mark.and_then(|mark| mark.breed);
        let hunter = self.people.iter().position(|villager| villager.id == who);

        if let Some(breed) = breed {
            self.tell(format!("The {} has been brought down.", breed.def().name), false);
        }

        // Whatever steadiness it lent goes with it.
        if breed == Some(Breed::OldOak) {
            self.stir(15.0);
        }

        let Some(index) = hunter else {
            return;
        };
        let warding = self.people[index].job == civ_content::job::Job::Warden;
        let risk = breed.map_or(if warding { 0.08 } else { 0.18 }, |breed| breed.def().risk);

        if !self.in_grace() && self.rng.chance(risk) {
            let name = species.def().name;

            self.injure(index, &format!("was hurt bringing down the marked {name}"));
        }
    }

    /// Whatever came of the fruit somebody gathered.
    pub(crate) fn voices(&mut self) {
        if !self.in_grace() && self.rng.chance(VOICES) {
            self.break_out(RiftKind::Whispers, None);
        }
    }

    /// Whether there are wolves about.
    pub(crate) fn wolves(&self) -> bool {
        self.wild
            .animals
            .iter()
            .any(|animal| animal.species == Species::Wolf && matches!(animal.life, Life::Alive))
    }
}
