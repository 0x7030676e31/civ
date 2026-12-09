//! What there is to do, and what finishing it does. Building, felling and breaking stone are here; getting
//! food is in `gather`. A task
//! is plain data, so that it can be saved, and finishing it is in one place.

use std::collections::BTreeMap;

use civ_content::{
    age::Age,
    building::{BuildingKind, Cost},
    job::Job,
    season::Season,
};
use civ_core::rng::Rng;
use civ_world::{TILE, vegetation::Planting};

use crate::{
    Sim,
    beasts::{Growth, GrowthKind},
    calendar::DAY_SECONDS,
    frontier::{FOG_CELL, Frontier},
    gather::{self, Shore},
    goods::{Good, Stock},
    grid::{Building, Grid, Material, Plan, PlantAt, Site, doorstep},
    heat::{DISTRICT, District, district_of},
    path::{find_path, walk_cost},
    people::{Text, Villager, resumed},
    rifts::Rift,
    sea::Sea,
    sky::Sky,
    terrain::Terrain,
    tiles::Tile,
    walker::{Walker, middle_of, search_outward, tile_of},
    wildlife::Animal,
};

/// How far from the camp's store a gatherer goes looking, and how far for work that was ordered, in tiles.
pub(crate) const REACH: i64 = 34;
/// How much farther each signpost sends gatherers, in tiles.
const SIGNPOST_REACH: i64 = 6;
/// How much faster each workshop in reach makes building.
const HASTE: f64 = 0.25;
/// Seconds spent stalking and cutting, how long a stalked animal stands, and the meat one trip brings.
const STALKING: f64 = 10.0;
const CUTTING: f64 = 5.0;
const STALKED: f64 = 40.0;
const MEAT_LOAD: u32 = 4;
/// Seconds it takes to bring a marked beast down, and how far from the camp hunters and wardens go after one.
const FACING_IT: f64 = 7.0;
const BEAST_HUNT: f64 = 45.0;
const WARDING: f64 = 24.0;
/// Seconds of drawing Flux, the chaos level from which it gives more, and how much it eases.
const DRAWING: f64 = 26.0;
const WILD: f64 = 70.0;
const EASED: f64 = 1.0;
const ORDER_REACH: f64 = 70.0;
/// What one trip brings in, and one cast of a line.
pub(crate) const YIELD: u32 = 3;
const FISH: u32 = 2;
/// How much a spell of tending adds to a crop.
const TENDED: f64 = 0.04;
/// How much a builder carries to a site, and for paving.
const LOAD: u32 = 5;
const ARMFUL: u32 = 8;
/// Seconds of work: felling, quarrying a face, a spell of building, handing over a load.
const TAKE_DOWN: f64 = 12.0;
const QUARRY: f64 = 14.0;
const SPELL: f64 = 4.0;
const HAND_OVER: f64 = 0.8;
/// Longer than any fire burns.
const UNTIL_OUT: f64 = 1e9;
/// How long a warden keeps order in one spot, how far from a district's middle, and the heat it takes away.
const KEEPING: f64 = 6.0;
const ABOUT: i64 = 3;
const KEPT: f64 = 0.12;
/// When what was cut down grows back.
const TREE_BACK: f64 = 4.0 * DAY_SECONDS;
const ROCK_BACK: f64 = 9.0 * DAY_SECONDS;
/// How long a claim holds, how long an unreachable target is shunned, and a fruitless search not repeated.
const CLAIMED: f64 = 90.0;
const SHUNNED: f64 = 45.0;
const FRUITLESS: f64 = 25.0;
/// A great work is raised in this many stages.
const STAGES: u8 = 3;
/// The search budget when asking whether somewhere can be reached.
const FAR: usize = 2500;

/// What is searched the land for.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, serde::Serialize, serde::Deserialize)]
pub(crate) enum Sought {
    Tree,
    Boulder,
}

/// Something only one person should set out for.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, serde::Serialize, serde::Deserialize)]
pub enum Claim {
    Plant(PlantAt),
    Paving(Tile),
    Raze(u32),
    /// A bush picked lately, which bears nothing for a while.
    Picked(PlantAt),
    /// An animal somebody is after.
    Prey(u32),
    /// Something a great beast left, which somebody is gathering.
    Growth(Tile),
    /// A square of the unknown, which an explorer is making for or could not get to.
    Cloud(i64, i64),
}

/// Where a load is going.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub enum Goal {
    Site(u32),
    Paving,
    Store,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct Load {
    pub good: Good,
    pub amount: u32,
    pub goal: Goal,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub enum Work {
    Fell(PlantAt),
    Break(PlantAt),
    Quarry,
    /// Taking material out of store, for a site or for paving; `most` is as much as is wanted.
    Fetch {
        material: Material,
        goal: Goal,
        most: u32,
    },
    Supply(u32),
    Store,
    Build(u32),
    Raze(u32),
    Lay(Tile),
    Pick(PlantAt),
    Cast,
    Harvest(u32),
    Tend(u32),
    /// Fighting a fire, for as long as it burns.
    Douse(u32),
    /// A warden's walk through a heated district.
    Patrol(Tile),
    /// Picking in a bloom held open, which bears the year round.
    Reap,
    /// Drawing Flux off at an altar.
    Draw,
    /// Stalking an animal, or cutting meat from its body.
    Butcher(u32),
    /// Going after a marked beast.
    Confront(u32),
    /// Gathering what a great beast left on a tile.
    Glean(Tile),
}

impl Work {
    pub(crate) fn claim(self) -> Option<Claim> {
        match self {
            Work::Fell(plant) | Work::Break(plant) | Work::Pick(plant) => Some(Claim::Plant(plant)),
            Work::Lay(tile) => Some(Claim::Paving(tile)),
            Work::Raze(id) => Some(Claim::Raze(id)),
            Work::Quarry
            | Work::Fetch { .. }
            | Work::Supply(_)
            | Work::Store
            | Work::Build(_)
            | Work::Cast
            | Work::Harvest(_)
            | Work::Tend(_)
            | Work::Douse(_)
            | Work::Patrol(_)
            | Work::Reap
            | Work::Draw => None,
            Work::Butcher(animal) | Work::Confront(animal) => Some(Claim::Prey(animal)),
            Work::Glean(tile) => Some(Claim::Growth(tile)),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, serde::Serialize, serde::Deserialize)]
pub struct Task {
    pub work: Work,
    /// Where to stand while doing it.
    pub stand: Tile,
    pub seconds: f64,
    /// What to face, in pixels.
    pub look: Option<(f64, f64)>,
    /// Real work, rather than picking something up or putting it down.
    pub busy: bool,
    #[serde(skip, default = "resumed")]
    pub label: Text,
}

/// What a piece of work brings about beyond what the worker can touch.
#[derive(Debug, Clone, Copy)]
pub(crate) enum Happened {
    /// A marked beast was brought down.
    Slain { who: u32, beast: u32 },
    /// Lantern fruit was gathered, which may bring voices.
    Ate,
}

/// Everything a villager's turn can touch, apart from the villager.
#[derive(Debug)]
pub(crate) struct Context<'a> {
    pub(crate) age: Age,
    pub(crate) terrain: &'a Terrain,
    pub(crate) grid: &'a mut Grid,
    pub(crate) stock: &'a mut Stock,
    pub(crate) claims: &'a mut BTreeMap<Claim, f64>,
    /// Searches that found nothing lately, by what was looked for.
    pub(crate) fruitless: &'a mut BTreeMap<Sought, f64>,
    pub(crate) rng: &'a mut Rng,
    pub(crate) now: f64,
    pub(crate) site: Tile,
    pub(crate) stonecutters: usize,
    pub(crate) season: Season,
    pub(crate) sky: &'a Sky,
    pub(crate) night: bool,
    /// The share of their pace people have, as fed as they are.
    pub(crate) vigour: f64,
    /// Where one can fish from, looked for once.
    pub(crate) shores: &'a mut Option<Vec<Shore>>,
    /// The district seething most, and the heat left behind by troubles.
    pub(crate) hottest: Option<District>,
    pub(crate) residue: &'a mut BTreeMap<District, f64>,
    /// What has broken out.
    pub(crate) rifts: &'a [Rift],
    pub(crate) animals: &'a mut Vec<Animal>,
    pub(crate) growths: &'a mut Vec<Growth>,
    pub(crate) happened: &'a mut Vec<Happened>,
    pub(crate) sea: &'a Sea,
    pub(crate) frontier: &'a Frontier,
    /// The chaos level, and how much of it work has drawn off this step.
    pub(crate) chaos: f64,
    pub(crate) eased: &'a mut f64,
}

impl Context<'_> {
    pub(crate) fn claim(&mut self, claim: Claim) {
        self.claims.insert(claim, self.now + CLAIMED);
    }

    pub(crate) fn shun(&mut self, claim: Claim) {
        self.claims.insert(claim, self.now + SHUNNED);
    }

    pub(crate) fn is_claimed(&self, claim: Claim) -> bool {
        self.claims.get(&claim).is_some_and(|&until| until > self.now)
    }

    pub(crate) fn can_stand(&self, tile: Tile) -> bool {
        walk_cost(self.grid, self.terrain)(tile).is_some()
    }

    fn can_reach(&self, from: Tile, to: Tile) -> bool {
        from == to || find_path(from, to, walk_cost(self.grid, self.terrain), FAR).is_some()
    }

    /// A tile to stand on while working at another: beside it for choice, else on it.
    pub(crate) fn stand_near(&self, tile: Tile, beside_first: bool) -> Option<Tile> {
        let beside = [(-1, 0), (1, 0), (0, 1), (0, -1)].map(|(dx, dy)| tile.moved(dx, dy));
        let mut options = beside.to_vec();

        if beside_first {
            options.push(tile);
        } else {
            options.insert(0, tile);
        }

        options.into_iter().find(|&option| self.can_stand(option))
    }

    /// A free tile by a building: whichever side is nearest of something open all round, else its doorstep.
    pub(crate) fn stand_by(&self, building: &Building, from: Tile) -> Tile {
        let area = building.area;
        let door = doorstep(building.kind, area, building.facing);

        if building.kind.door().is_none() {
            let mut sides: Vec<Tile> = (0..area.width)
                .flat_map(|i| {
                    [
                        Tile::new(area.x + i, area.y + area.height),
                        Tile::new(area.x + i, area.y - 1),
                    ]
                })
                .chain((0..area.height).flat_map(|i| {
                    [
                        Tile::new(area.x - 1, area.y + i),
                        Tile::new(area.x + area.width, area.y + i),
                    ]
                }))
                .collect();

            sides.sort_by_key(|tile| (tile.x - from.x).pow(2) + (tile.y - from.y).pow(2));

            if let Some(side) = sides.into_iter().find(|&tile| self.can_stand(tile)) {
                return side;
            }
        }

        if self.can_stand(door) {
            return door;
        }

        (area.y - 1..=area.y + area.height)
            .flat_map(|y| (area.x - 1..=area.x + area.width).map(move |x| Tile::new(x, y)))
            .find(|&tile| self.can_stand(tile))
            .unwrap_or(door)
    }

    /// Where goods of a sort are dropped and fetched: wood at the nearest woodpile, else at the campfire.
    fn depot(&self, from: Tile, good: Good) -> Tile {
        let nearest = |kind: BuildingKind| {
            self.grid
                .buildings
                .values()
                .filter(|building| building.kind == kind && building.stands())
                .min_by_key(|building| (building.area.x - from.x).pow(2) + (building.area.y - from.y).pow(2))
        };
        let pile = match good {
            Good::Wood => nearest(BuildingKind::Woodpile),
            Good::Wheat => nearest(BuildingKind::Storehouse),
            Good::Stone | Good::Berries | Good::Fish | Good::Meat | Good::Flux => None,
        };

        pile.or_else(|| nearest(BuildingKind::Campfire))
            .map_or(self.site, |building| self.stand_by(building, from))
    }

    /// The home somebody sleeps in, or the campfire if there is none, with its doorstep.
    pub(crate) fn shelter(&self, who: u32) -> Option<(u32, Tile)> {
        let building = self.grid.buildings.get(&self.grid.home_of(who)?)?;

        Some((building.id, self.stand_by(building, self.site)))
    }

    /// The share of their pace people have on a tile: what hunger and the weather leave them.
    pub(crate) fn footing(&self, tile: Tile) -> f64 {
        let (open, paved) = self.sky.pace(self.night);

        self.vigour * if self.grid.is_paved(tile) { paved } else { open }
    }

    pub(crate) fn nearest_fire(&self, from: Tile) -> Option<u32> {
        self.grid
            .buildings
            .values()
            .filter(|building| building.fire.is_some())
            .min_by_key(|building| (building.area.x - from.x).pow(2) + (building.area.y - from.y).pow(2))
            .map(|building| building.id)
    }

    pub(crate) fn douse(&self, id: u32, from: Tile) -> Option<Task> {
        let building = self.grid.buildings.get(&id)?;

        Some(Task {
            look: Some(centre(building)),
            ..task(
                Work::Douse(id),
                self.stand_by(building, from),
                UNTIL_OUT,
                "Fighting the fire",
            )
        })
    }

    /// How much a trip for wood or stone brings in: more with a smithy near enough to fetch tools from.
    fn haul(&self, at: Tile) -> u32 {
        YIELD + self.grid.strength_at(BuildingKind::Smithy, at, 1, self.now) as u32
    }

    /// How far a gatherer goes looking: signposts about the camp send them farther.
    pub(crate) fn gathering_reach(&self) -> i64 {
        let posts = self
            .grid
            .strength_at(BuildingKind::Signpost, self.site, 2, self.now);

        REACH + SIGNPOST_REACH * posts as i64
    }

    fn in_store(&self, material: Material) -> u32 {
        self.stock.whole(material.into())
    }
}

/// Where to look to face a thing from a spot: the nearest point of the building at the middle `at`, so that
/// somebody beside a long field faces the field and not its far end.
pub(crate) fn aim(grid: &Grid, stand: Tile, at: (f64, f64)) -> (f64, f64) {
    let tile = Tile::new((at.0 as i64).div_euclid(TILE), (at.1 as i64).div_euclid(TILE));
    let Some(building) = grid.building_at(tile) else {
        return at;
    };
    let (area, (x, y)) = (building.area, middle_of(stand));
    let (left, top) = ((area.x * TILE) as f64, (area.y * TILE) as f64);
    let (right, bottom) = (
        left + (area.width * TILE) as f64,
        top + (area.height * TILE) as f64,
    );

    (x.clamp(left, right), y.clamp(top, bottom))
}

pub(crate) fn centre(building: &Building) -> (f64, f64) {
    let area = building.area;

    (
        (area.x * TILE + area.width * TILE / 2) as f64,
        (area.y * TILE + area.height * TILE / 2) as f64,
    )
}

pub(crate) fn task(work: Work, stand: Tile, seconds: f64, label: &'static str) -> Task {
    Task {
        work,
        stand,
        seconds,
        look: None,
        busy: true,
        label,
    }
}

fn take_down(plant: PlantAt, tree: bool, stand: Tile, label: &'static str) -> Task {
    let work = if tree {
        Work::Fell(plant)
    } else {
        Work::Break(plant)
    };

    Task {
        look: Some((plant.0 as f64, plant.1 as f64 - 4.0)),
        ..task(work, stand, TAKE_DOWN, label)
    }
}

/// The nearest ordered tree or boulder that can be got to; failing that, the nearest walled in one.
fn nearest_order(
    context: &Context<'_>,
    villager: &Villager,
    tree: bool,
) -> (Option<(PlantAt, Tile)>, Option<PlantAt>) {
    let here = villager.walker.tile();
    let mut candidates: Vec<(f64, PlantAt, Tile)> = Vec::new();
    let mut shut: Option<(f64, PlantAt)> = None;

    for (&plant, order) in &context.grid.orders {
        let distance = libm::hypot(
            plant.0 as f64 - villager.walker.x,
            plant.1 as f64 - villager.walker.y,
        );

        if order.tree != tree || context.is_claimed(Claim::Plant(plant)) || distance >= ORDER_REACH * 16.0 {
            continue;
        }

        let on = tile_of(plant.0 as f64, plant.1 as f64);

        match context.stand_near(on, true) {
            Some(stand) => candidates.push((distance, plant, stand)),
            None if shut.is_none_or(|(held, _)| distance < held) => shut = Some((distance, plant)),
            None => {}
        }
    }

    candidates.sort_by(|a, b| a.0.total_cmp(&b.0));

    // Only the nearest few are tried: asking the way to a walled in tree is not cheap.
    for &(distance, plant, stand) in candidates.iter().take(5) {
        if context.can_reach(here, stand) {
            return (Some((plant, stand)), None);
        }

        if shut.is_none_or(|(held, _)| distance < held) {
            shut = Some((distance, plant));
        }
    }

    (None, shut.map(|(_, plant)| plant))
}

/// A tree to fell to open the way to one that is walled in: the nearest to it that can be got to.
fn way_through(context: &Context<'_>, villager: &Villager, goal: PlantAt) -> Option<(PlantAt, Tile)> {
    let middle = tile_of(goal.0 as f64, goal.1 as f64);
    let mut trees: Vec<(f64, PlantAt, Tile)> = Vec::new();

    for dy in -7..=7 {
        for dx in -7..=7 {
            let tile = middle.moved(dx, dy);

            for plant in context.grid.standing_on(context.terrain, tile) {
                let at = (plant.x, plant.y);

                if !plant.kind.is_tree() || context.is_claimed(Claim::Plant(at)) {
                    continue;
                }

                if let Some(stand) = context.stand_near(tile, true) {
                    let distance = libm::hypot((plant.x - goal.0) as f64, (plant.y - goal.1) as f64);

                    trees.push((distance, at, stand));
                }
            }
        }
    }

    trees.sort_by(|a, b| a.0.total_cmp(&b.0));

    trees
        .into_iter()
        .take(12)
        .find(|&(_, _, stand)| context.can_reach(villager.walker.tile(), stand))
        .map(|(_, plant, stand)| (plant, stand))
}

/// The nearest plant of a sort about the camp that nobody else is after.
fn find_plant(
    context: &mut Context<'_>,
    sort: Sought,
    wanted: impl Fn(&Planting) -> bool,
) -> Option<(PlantAt, Tile)> {
    if context
        .fruitless
        .get(&sort)
        .is_some_and(|&until| until > context.now)
    {
        return None;
    }

    let home = context.site;
    let found = search_outward(home, context.gathering_reach(), |tile| {
        let plant = context
            .grid
            .standing_on(context.terrain, tile)
            .into_iter()
            .find(|plant| wanted(plant) && !context.is_claimed(Claim::Plant((plant.x, plant.y))))?;
        let stand = context.stand_near(tile, true)?;

        Some(((plant.x, plant.y), stand))
    });

    if found.is_none() {
        context.fruitless.insert(sort, context.now + FRUITLESS);
    }

    found
}

fn cut_wood(context: &mut Context<'_>, villager: &Villager) -> Result<Task, &'static str> {
    let (ordered, walled) = nearest_order(context, villager, true);

    if let Some((plant, stand)) = ordered {
        return Ok(take_down(plant, true, stand, "Clearing the way"));
    }

    // What is wanted down is walled in by the wood: cut towards it.
    if let Some((plant, stand)) = walled.and_then(|goal| way_through(context, villager, goal)) {
        return Ok(take_down(plant, true, stand, "Cutting a way through"));
    }

    find_plant(context, Sought::Tree, |plant| plant.kind.is_tree())
        .map(|(plant, stand)| take_down(plant, true, stand, "Felling a tree"))
        .ok_or("No trees within reach")
}

fn cut_stone(context: &mut Context<'_>, villager: &Villager) -> Result<Task, &'static str> {
    if let (Some((plant, stand)), _) = nearest_order(context, villager, false) {
        return Ok(take_down(plant, false, stand, "Clearing a boulder"));
    }

    if let Some((plant, stand)) = find_plant(context, Sought::Boulder, |plant| !plant.kind.is_tree()) {
        return Ok(take_down(plant, false, stand, "Breaking a boulder"));
    }

    let face = search_outward(context.site, context.gathering_reach(), |tile| {
        (context.terrain.at(tile.moved(1, 0)).steep && context.can_stand(tile)).then_some(tile)
    });

    face.map(|stand| Task {
        look: Some(middle_of(stand.moved(1, 0))),
        ..task(Work::Quarry, stand, QUARRY, "Quarrying a rock face")
    })
    .ok_or("No stone within reach")
}

/// Planned tiles that can be worked on and nobody has taken on, nearest first.
fn ready_plans(context: &Context<'_>, villager: &Villager) -> Vec<(Tile, Plan)> {
    let apart = |tile: Tile| {
        let (x, y) = middle_of(tile);

        libm::hypot(x - villager.walker.x, y - villager.walker.y)
    };
    let mut plans: Vec<(Tile, Plan)> = context
        .grid
        .plans
        .iter()
        .map(|(&tile, &plan)| (tile, plan))
        .filter(|&(tile, _)| {
            !context.is_claimed(Claim::Paving(tile)) && context.grid.is_ready(context.terrain, tile)
        })
        .collect();

    plans.sort_by(|a, b| apart(a.0).total_cmp(&apart(b.0)));

    plans
}

/// What one tile of a plan takes: the material and how much, or nothing.
fn price(plan: Plan) -> Option<(Material, u32)> {
    let Plan::Lay(surface) = plan else { return None };
    let cost = surface.def().cost;

    Material::BOTH
        .into_iter()
        .map(|material| (material, material.of(cost)))
        .find(|&(_, amount)| amount > 0)
}

fn lay(context: &Context<'_>, tile: Tile, plan: Plan) -> Option<Task> {
    let stand = context.stand_near(tile, false)?;
    let (seconds, label) = match plan {
        Plan::Lay(surface) if surface.is_road() => (surface.work(), "Laying a road"),
        Plan::Lay(surface) => (surface.work(), "Laying a floor"),
        Plan::TakeUp => (1.4, "Taking up paving"),
    };

    Some(Task {
        look: (stand != tile).then(|| middle_of(tile)),
        ..task(Work::Lay(tile), stand, seconds, label)
    })
}

fn fetch(context: &Context<'_>, villager: &Villager, material: Material, goal: Goal, most: u32) -> Task {
    let label = match material {
        Material::Wood => "Fetching wood",
        Material::Stone => "Fetching stone",
    };
    let work = Work::Fetch { material, goal, most };

    Task {
        busy: false,
        ..task(
            work,
            context.depot(villager.walker.tile(), material.into()),
            HAND_OVER,
            label,
        )
    }
}

fn pave(context: &mut Context<'_>, villager: &Villager) -> Result<Task, &'static str> {
    let ready = ready_plans(context, villager);
    let mut waiting = if context.grid.plans.is_empty() {
        "Nothing to build"
    } else {
        "Waiting for the way to be cleared"
    };

    for &(tile, plan) in &ready {
        match price(plan) {
            None => {
                if let Some(task) = lay(context, tile, plan) {
                    return Ok(task);
                }
            }
            Some((material, amount)) if context.in_store(material) >= amount => {
                let needed = ready
                    .iter()
                    .filter_map(|&(_, plan)| price(plan))
                    .filter(|&(other, _)| other == material)
                    .map(|(_, amount)| amount)
                    .sum();

                return Ok(fetch(
                    context,
                    villager,
                    material,
                    Goal::Paving,
                    ARMFUL.min(needed),
                ));
            }
            Some((Material::Wood, _)) => waiting = "Waiting for wood",
            Some((Material::Stone, _)) => waiting = "Waiting for stone",
        }
    }

    Err(waiting)
}

fn build(context: &mut Context<'_>, villager: &Villager) -> Result<Task, &'static str> {
    let here = villager.walker.tile();
    let mut waiting = None;
    let sites: Vec<(u32, Site, Cost)> = context
        .grid
        .buildings
        .values()
        .filter(|building| building.razing.is_none())
        .filter_map(|building| Some((building.id, building.site?, building.need())))
        .collect();

    for (id, site, cost) in sites {
        if site.blocked {
            waiting = Some("Waiting for the way to be cleared");

            continue;
        }

        for material in Material::BOTH {
            let missing = site.missing(material, cost);

            if missing == 0 {
                continue;
            }

            if context.in_store(material) < 1 {
                waiting = Some(match material {
                    Material::Wood => "Waiting for wood",
                    Material::Stone => "Waiting for stone",
                });

                continue;
            }

            return Ok(fetch(
                context,
                villager,
                material,
                Goal::Site(id),
                LOAD.min(missing),
            ));
        }

        if site.supplied(cost)
            && let Some(building) = context.grid.buildings.get(&id)
        {
            return Ok(Task {
                look: Some(centre(building)),
                ..task(
                    Work::Build(id),
                    context.stand_by(building, here),
                    SPELL,
                    "Building",
                )
            });
        }
    }

    let razing = context.grid.buildings.values().find(|building| {
        building.razing.is_some() && building.fire.is_none() && !context.is_claimed(Claim::Raze(building.id))
    });

    if let Some(building) = razing {
        return Ok(Task {
            look: Some(centre(building)),
            ..task(
                Work::Raze(building.id),
                context.stand_by(building, here),
                SPELL,
                "Taking a building down",
            )
        });
    }

    let paving = match pave(context, villager) {
        Ok(task) => return Ok(task),
        Err(reason) => reason,
    };

    // With nobody to break stone, builders shift boulders out of their own way.
    if context.stonecutters == 0
        && let (Some((plant, stand)), _) = nearest_order(context, villager, false)
    {
        return Ok(take_down(plant, false, stand, "Clearing a boulder"));
    }

    Err(waiting.unwrap_or(paving))
}

/// Wardens walk the most heated district, or the camp if none is.
fn patrol(context: &mut Context<'_>) -> Result<Task, &'static str> {
    let middle = context.hottest.map_or(context.site, |(column, row)| {
        Tile::new(column * DISTRICT + DISTRICT / 2, row * DISTRICT + DISTRICT / 2)
    });
    let target = middle.moved(context.rng.int(-ABOUT, ABOUT), context.rng.int(-ABOUT, ABOUT));

    if !context.can_stand(target) {
        return Err("Looking for a way through");
    }

    Ok(task(Work::Patrol(target), target, KEEPING, "Keeping order"))
}

/// Goes after the marked beast nearest the camp, within a distance in tiles, that nobody else is after and
/// that has not been left alone.
fn confront(context: &mut Context<'_>, reach: f64, label: &'static str) -> Option<Task> {
    let home = context.site;
    let away = |animal: &Animal| {
        let tile = animal.walker.tile();

        libm::hypot((tile.x - home.x) as f64, (tile.y - home.y) as f64)
    };
    let (id, tile, look) = context
        .animals
        .iter()
        .filter(|animal| {
            animal.is_alive()
                && animal.mark.is_some_and(|mark| !mark.spared)
                && away(animal) < reach
                && !context.is_claimed(Claim::Prey(animal.id))
        })
        .min_by(|a, b| away(a).total_cmp(&away(b)))
        .map(|animal| {
            (
                animal.id,
                animal.walker.tile(),
                (animal.walker.x, animal.walker.y),
            )
        })?;
    let stand = context.stand_near(tile, true).unwrap_or(tile);

    if let Some(quarry) = context.animals.iter_mut().find(|animal| animal.id == id) {
        quarry.stalked = STALKED;
    }

    Some(Task {
        look: Some(look),
        ..task(Work::Confront(id), stand, FACING_IT, label)
    })
}

/// Brings the beast down if it is still there and still fair game, and takes the Flux out of it.
fn slay(context: &mut Context<'_>, villager: &mut Villager, id: u32) {
    let here = villager.walker.tile();
    let Some(animal) = context.animals.iter_mut().find(|animal| animal.id == id) else {
        return;
    };
    let there = animal.walker.tile();
    let near = (there.x - here.x).abs().max((there.y - here.y).abs()) <= 3;

    if !near || !animal.is_alive() || animal.mark.is_none_or(|mark| mark.spared) {
        return;
    }

    let amount = Sim::flux_in(animal.species, animal.mark.and_then(|mark| mark.breed));

    animal.slay(context.now);
    villager.load = Some(Load {
        good: Good::Flux,
        amount,
        goal: Goal::Store,
    });
    context.happened.push(Happened::Slain {
        who: villager.id,
        beast: id,
    });
}

/// What a great beast has left of the sorts wanted, nearest the camp first and ordered ones before the rest.
pub(crate) fn glean(context: &mut Context<'_>, wanted: &[GrowthKind]) -> Option<Task> {
    let home = context.site;
    let away = |tile: Tile| libm::hypot((tile.x - home.x) as f64, (tile.y - home.y) as f64);
    let reach = context.gathering_reach() as f64;
    let found = context
        .growths
        .iter()
        .filter(|growth| {
            wanted.contains(&growth.kind)
                && away(growth.tile) < reach
                && !context.is_claimed(Claim::Growth(growth.tile))
        })
        .min_by(|a, b| {
            b.ordered
                .cmp(&a.ordered)
                .then(away(a.tile).total_cmp(&away(b.tile)))
        })?;
    let (tile, kind) = (found.tile, found.kind);
    let stand = context.stand_near(tile, true)?;
    let (seconds, label) = match kind {
        GrowthKind::Moss => (8.0, "Picking where the Mossback walked"),
        GrowthKind::Pine => (10.0, "Felling a sprung pine"),
        GrowthKind::Fruit => (8.0, "Gathering lantern fruit"),
    };

    Some(Task {
        look: Some(middle_of(tile)),
        ..task(Work::Glean(tile), stand, seconds, label)
    })
}

/// Takes one gathering from what is on a tile.
fn gather_growth(context: &mut Context<'_>, villager: &mut Villager, tile: Tile) {
    let Some(at) = context.growths.iter().position(|growth| growth.tile == tile) else {
        return;
    };
    let growth = &mut context.growths[at];
    let kind = growth.kind;

    // One that was ordered down comes out roots and all.
    growth.left = if growth.ordered {
        0
    } else {
        growth.left.saturating_sub(1)
    };

    if growth.left == 0 {
        context.growths.remove(at);
    }

    let (good, amount) = if kind == GrowthKind::Pine {
        (Good::Wood, context.haul(villager.walker.tile()))
    } else {
        (Good::Berries, YIELD)
    };

    if kind == GrowthKind::Fruit {
        context.stock.flux += 1.0;
        context.happened.push(Happened::Ate);
    }

    villager.load = Some(Load {
        good,
        amount,
        goal: Goal::Store,
    });
}

/// A hunter fetches the meat of whatever lies dead, however it died, before killing anything.
fn hunt(context: &mut Context<'_>) -> Result<Task, &'static str> {
    let home = context.site;
    let away = |animal: &Animal| {
        let tile = animal.walker.tile();

        libm::hypot((tile.x - home.x) as f64, (tile.y - home.y) as f64)
    };
    // What is not right is seen to first.
    if let Some(task) = confront(context, BEAST_HUNT, "Hunting a beast that is not right") {
        return Ok(task);
    }

    let reach = context.gathering_reach() as f64;
    let nearest = |wanted: fn(&Animal) -> bool| {
        context
            .animals
            .iter()
            .filter(|&animal| {
                wanted(animal) && away(animal) < reach && !context.is_claimed(Claim::Prey(animal.id))
            })
            .min_by(|a, b| away(a).total_cmp(&away(b)))
    };
    let body = nearest(|animal| animal.meat() > 0);
    let prey = body.or_else(|| {
        nearest(|animal| animal.is_alive() && animal.mark.is_none() && animal.species.def().game)
    });
    let Some(animal) = prey else {
        return Err("No game within reach");
    };
    let tile = animal.walker.tile();
    let look = (animal.walker.x, animal.walker.y);
    let stand = context.stand_near(tile, true).unwrap_or(tile);
    let (seconds, label) = if body.is_some() {
        (CUTTING, "Cutting meat from a body")
    } else {
        (STALKING, "Stalking game")
    };
    let id = animal.id;

    // The quarry freezes while it is being stalked.
    if body.is_none()
        && let Some(quarry) = context.animals.iter_mut().find(|animal| animal.id == id)
    {
        quarry.stalked = STALKED;
    }

    Ok(Task {
        look: Some(look),
        ..task(Work::Butcher(id), stand, seconds, label)
    })
}

/// Brings down the quarry if it still lives, and takes as much meat as can be carried.
fn butcher(context: &mut Context<'_>, villager: &mut Villager, id: u32) {
    let here = villager.walker.tile();
    let Some(animal) = context.animals.iter_mut().find(|animal| animal.id == id) else {
        return;
    };
    let there = animal.walker.tile();

    // It may have got away.
    if (there.x - here.x).abs().max((there.y - here.y).abs()) > 3 {
        return;
    }

    if animal.is_alive() {
        animal.die(context.now, 1.0);
    }

    let amount = animal.strip(MEAT_LOAD, context.now);

    if amount > 0 {
        villager.load = Some(Load {
            good: Good::Meat,
            amount,
            goal: Goal::Store,
        });
    }
}

/// A flux-weaver goes to an altar and draws Flux off.
fn draw(context: &mut Context<'_>, villager: &Villager) -> Result<Task, &'static str> {
    let altars: Vec<&Building> = context
        .grid
        .buildings
        .values()
        .filter(|building| building.kind == BuildingKind::FluxAltar && building.works(context.now))
        .collect();
    let altar = context.rng.pick(&altars).ok_or("There is no Flux altar")?;

    Ok(Task {
        look: Some(centre(altar)),
        ..task(
            Work::Draw,
            context.stand_by(altar, villager.walker.tile()),
            DRAWING,
            "Drawing Flux",
        )
    })
}

/// What somebody with empty hands does next, or why they have nothing to do.
pub(crate) fn decide(context: &mut Context<'_>, villager: &Villager) -> Result<Task, &'static str> {
    match villager.job {
        Job::Woodcutter => {
            glean(context, &[GrowthKind::Pine]).map_or_else(|| cut_wood(context, villager), Ok)
        }
        Job::Stonecutter => cut_stone(context, villager),
        Job::Builder => build(context, villager),
        Job::Forager => gather::forage(context),
        Job::Farmer => gather::farm(context, villager),
        Job::Fisher => gather::fish(context),
        Job::Idle => Err("Waiting for work"),
        // Wardens drive off marked beasts that come near.
        Job::Warden => confront(context, WARDING, "Warding off a beast").map_or_else(|| patrol(context), Ok),
        Job::FluxWeaver => draw(context, villager),
        Job::Hunter => hunt(context),
        // Explorers see to themselves on the way.
        Job::Explorer => Err("Resting between journeys"),
        Job::Priest => Err("This work is not in the game yet"),
    }
}

/// Takes what somebody carries where it belongs: a building site, a road, or into store.
pub(crate) fn deliver(context: &mut Context<'_>, villager: &mut Villager, load: Load) -> Task {
    let here = villager.walker.tile();

    match load.goal {
        Goal::Site(id) => {
            if let Some(building) = context.grid.buildings.get(&id)
                && building.site.is_some()
            {
                return Task {
                    look: Some(centre(building)),
                    busy: false,
                    ..task(
                        Work::Supply(id),
                        context.stand_by(building, here),
                        HAND_OVER,
                        "Carrying to the building site",
                    )
                };
            }
        }
        Goal::Paving => {
            for (tile, plan) in ready_plans(context, villager) {
                if price(plan).is_some_and(|(material, amount)| {
                    Good::from(material) == load.good && amount <= load.amount
                }) && let Some(task) = lay(context, tile, plan)
                {
                    return task;
                }
            }
        }
        Goal::Store => {}
    }

    // Whatever it was meant for is gone, so the goods go into store.
    villager.load = Some(Load {
        goal: Goal::Store,
        ..load
    });

    let label = match load.good {
        Good::Wood => "Carrying wood to store",
        Good::Stone => "Carrying stone to store",
        Good::Berries => "Carrying berries to store",
        Good::Fish => "Carrying fish to store",
        Good::Meat => "Carrying meat to store",
        Good::Wheat => "Carrying wheat to store",
        Good::Flux => "Carrying Flux to store",
    };

    Task {
        busy: false,
        ..task(Work::Store, context.depot(here, load.good), HAND_OVER, label)
    }
}

/// What the end of a piece of work does.
pub(crate) fn finish(context: &mut Context<'_>, villager: &mut Villager, work: Work) {
    let brought = |good, amount| {
        Some(Load {
            good,
            amount,
            goal: Goal::Store,
        })
    };

    match work {
        // A fire is fought until it is out, which is seen to elsewhere.
        Work::Douse(_) => {}
        Work::Patrol(tile) => *context.residue.entry(district_of(tile)).or_insert(0.0) -= KEPT,
        Work::Fell(plant) => {
            context.grid.fell(context.terrain, plant, context.now + TREE_BACK);
            villager.load = brought(Good::Wood, context.haul(villager.walker.tile()));
        }
        Work::Break(plant) => {
            context.grid.fell(context.terrain, plant, context.now + ROCK_BACK);
            villager.load = brought(Good::Stone, context.haul(villager.walker.tile()));
        }
        Work::Quarry => villager.load = brought(Good::Stone, context.haul(villager.walker.tile())),
        Work::Pick(bush) => {
            context
                .claims
                .insert(Claim::Picked(bush), context.now + DAY_SECONDS);
            villager.load = brought(Good::Berries, YIELD);
        }
        Work::Cast => {
            // Fish bite better in the rain.
            villager.load = brought(Good::Fish, FISH + u32::from(context.sky.is_wet()));
        }
        Work::Harvest(id) => {
            if let Some(field) = context.grid.buildings.get(&id)
                && field.crop.is_some_and(|crop| crop.loads > 0)
            {
                villager.load = brought(Good::Wheat, gather::harvest(context, field));

                if let Some(crop) = context.grid.buildings.get_mut(&id).and_then(|b| b.crop.as_mut()) {
                    crop.loads -= 1;
                }
            }
        }
        Work::Tend(id) => {
            if let Some(crop) = context.grid.buildings.get_mut(&id).and_then(|b| b.crop.as_mut())
                && crop.loads == 0
            {
                crop.growth = (crop.growth + TENDED).min(1.0);
            }
        }
        Work::Fetch { material, goal, most } => take(context, villager, (material, goal, most)),
        Work::Supply(id) => {
            if let Some(load) = villager.load
                && let Some(site) = context.grid.buildings.get_mut(&id).and_then(|b| b.site.as_mut())
            {
                let at = usize::from(load.good == Good::Stone);

                site.coming[at] = site.coming[at].saturating_sub(load.amount);
                site.delivered[at] += load.amount;
                villager.load = None;
            }
        }
        Work::Store => {
            if let Some(load) = villager.load.take() {
                *context.stock.of_mut(load.good) += f64::from(load.amount);
            }
        }
        Work::Build(id) => raise(context, id),
        Work::Reap => villager.load = brought(Good::Berries, YIELD),
        Work::Butcher(animal) => butcher(context, villager, animal),
        Work::Confront(animal) => slay(context, villager, animal),
        Work::Glean(tile) => gather_growth(context, villager, tile),
        Work::Draw => {
            // Wilder times give up more Flux, and drawing it off takes some of the edge away.
            villager.load = brought(Good::Flux, 1 + u32::from(context.chaos >= WILD));
            *context.eased += EASED;
        }
        Work::Raze(id) => raze(context, id),
        Work::Lay(tile) => {
            let cost = context.grid.plans.get(&tile).copied().and_then(price);

            if context.grid.complete(context.terrain, tile)
                && let (Some((material, amount)), Some(load)) = (cost, villager.load)
                && load.good == Good::from(material)
            {
                villager.load = (load.amount > amount).then(|| Load {
                    amount: load.amount - amount,
                    ..load
                });
            }
        }
    }
}

/// Takes material out of store, as much as is still wanted.
fn take(context: &mut Context<'_>, villager: &mut Villager, (material, goal, most): (Material, Goal, u32)) {
    // The site may have been called off, or supplied by another, on the way here.
    let wanted = match goal {
        Goal::Site(id) => context
            .grid
            .buildings
            .get(&id)
            .and_then(|building| Some(building.site?.missing(material, building.need()))),
        Goal::Paving | Goal::Store => Some(most),
    };
    let amount = most.min(wanted.unwrap_or(0)).min(context.in_store(material));

    if amount == 0 {
        return;
    }

    *context.stock.of_mut(material.into()) -= f64::from(amount);

    if let Goal::Site(id) = goal
        && let Some(site) = context.grid.buildings.get_mut(&id).and_then(|b| b.site.as_mut())
    {
        site.coming[material as usize] += amount;
    }

    villager.load = Some(Load {
        good: material.into(),
        amount,
        goal,
    });
}

/// Builder seconds to put a building up.
pub fn build_work(kind: BuildingKind) -> f64 {
    let cost = kind.def().cost;

    6.0 + 0.6 * f64::from(cost.wood + cost.stone)
}

fn raise(context: &mut Context<'_>, id: u32) {
    let Some(building) = context.grid.buildings.get_mut(&id) else {
        return;
    };
    let Some(mut site) = building.site else {
        return;
    };
    let tile = Tile::new(building.area.x, building.area.y);
    let workshops = context
        .grid
        .strength_at(BuildingKind::Workshop, tile, 2, context.now);
    let Some(building) = context.grid.buildings.get_mut(&id) else {
        return;
    };

    site.progress += SPELL * (1.0 + workshops * HASTE) / build_work(building.kind);
    building.site = Some(site);

    if site.progress < 1.0 {
        return;
    }

    building.site = None;

    if site.widening {
        building.widened += 1;
    }

    if building.kind.is_great_work() && !site.widening {
        building.stage += 1;

        if building.stage < STAGES {
            building.site = Some(Site::default());
        }
    }

    context.grid.forget();
}

/// Taking something down is half the work of putting it up, and gives back half of what went in.
fn raze(context: &mut Context<'_>, id: u32) {
    let Some(building) = context.grid.buildings.get_mut(&id) else {
        return;
    };
    let kind = building.kind;
    let Some(done) = building.razing.as_mut() else {
        return;
    };

    *done += SPELL / (build_work(kind) * 0.5);

    if *done < 1.0 {
        return;
    }

    let unfinished = building.site.filter(|site| !site.widening);
    let back = unfinished.map_or_else(
        || Material::BOTH.map(|material| material.of(kind.def().cost) / 2),
        |site| site.delivered,
    );
    let set_in = f64::from(kind.def().cost.flux);

    context.stock.flux += libm::floor(set_in * if unfinished.is_some() { 1.0 } else { 0.5 });

    context.stock.wood += f64::from(back[0]);
    context.stock.stone += f64::from(back[1]);
    context.grid.remove(id);
    context.grid.refresh_orders(context.terrain);
}

/// How long a square is another explorer's, and how long one nobody could get to is left alone.
const SOUGHT: f64 = 240.0;
const BARRED: f64 = 30.0 * DAY_SECONDS;
/// The longest leg of a journey planned in one go, in tiles.
const LEG: f64 = 22.0;

/// How far someone has got on a long way.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Progress {
    Going,
    Arrived,
    Lost,
}

impl Context<'_> {
    /// A square of the unknown for an explorer to make for: close by, on the edge of what is known.
    pub(crate) fn unknown_for(&mut self, from: Tile) -> Option<Tile> {
        let (column, row) = (self.site.x.div_euclid(FOG_CELL), self.site.y.div_euclid(FOG_CELL));
        let mut best: Option<(f64, Tile, (i64, i64))> = None;

        // Rings out from home; anything much farther than the best found could not score better.
        for reach in 1..=40_i64 {
            if best.is_some_and(|(score, _, _)| (reach * 3) as f64 > score) {
                break;
            }

            for dy in -reach..=reach {
                for dx in -reach..=reach {
                    let (across, down) = (column + dx, row + dy);

                    if dx.abs().max(dy.abs()) != reach
                        || self.frontier.cell(across, down)
                        || self.is_claimed(Claim::Cloud(across, down))
                    {
                        continue;
                    }

                    let tile = Tile::new(across * FOG_CELL + FOG_CELL / 2, down * FOG_CELL + FOG_CELL / 2);

                    // Asking only what kind of country it is spares making all of it just to rule it out.
                    if self.terrain.world.biome_at(tile.x, tile.y).def().water {
                        continue;
                    }

                    // Near to hand counts for more than near to home.
                    let score =
                        libm::hypot((tile.x - from.x) as f64, (tile.y - from.y) as f64) + (reach * 3) as f64;

                    if best.is_none_or(|(held, _, _)| score < held) {
                        best = Some((score, tile, (across, down)));
                    }
                }
            }
        }

        let (_, tile, (across, down)) = best?;

        self.claims.insert(Claim::Cloud(across, down), self.now + SOUGHT);

        Some(tile)
    }

    /// Leaves a square of the unknown alone for long: no way to it could be found.
    pub(crate) fn give_up(&mut self, tile: Tile) {
        let cell = Claim::Cloud(tile.x.div_euclid(FOG_CELL), tile.y.div_euclid(FOG_CELL));

        self.claims.insert(cell, self.now + BARRED);
    }

    /// Walks somebody a long way, a leg at a time: planning a whole journey at once would be slow, and the
    /// country has to be seen to be known. `failures` counts legs in a row that could not be planned.
    pub(crate) fn journey(&self, walker: &mut Walker, goal: Tile, failures: u32) -> Progress {
        let here = walker.tile();
        let distance = libm::hypot((goal.x - here.x) as f64, (goal.y - here.y) as f64);

        if distance <= 2.0 && !walker.is_moving() {
            return Progress::Arrived;
        }

        if walker.is_moving() || distance <= LEG && walker.go_to(self.grid, self.terrain, goal, JOURNEY) {
            return Progress::Going;
        }

        let bearing = libm::atan2((goal.y - here.y) as f64, (goal.x - here.x) as f64);
        let cost = walk_cost(self.grid, self.terrain);

        // Straight on for choice; failing that, ever wider of the mark.
        for turn in [0.0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9]
            .into_iter()
            .skip(failures.min(4) as usize)
        {
            let stride = LEG.min(distance);
            let aim = here.moved(
                libm::floor(libm::cos(bearing + turn) * stride + 0.5) as i64,
                libm::floor(libm::sin(bearing + turn) * stride + 0.5) as i64,
            );
            let open = search_outward(aim, 4, |tile| cost(tile).map(|_| tile));

            if open.is_some_and(|open| walker.go_to(self.grid, self.terrain, open, JOURNEY)) {
                return Progress::Going;
            }
        }

        Progress::Lost
    }
}

/// The budget for one leg of a journey.
const JOURNEY: usize = 4500;

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Sim;

    #[test]
    fn somebody_by_a_long_building_faces_the_part_beside_them() {
        let sim = Sim::new("civ");
        let building = sim
            .grid
            .buildings
            .values()
            .max_by_key(|building| building.area.width)
            .expect("the camp has buildings");
        let area = building.area;
        // Below its left end, where the middle of it is far to the side.
        let stand = Tile::new(area.x, area.y + area.height);
        let (x, y) = aim(&sim.grid, stand, centre(building));

        assert_eq!(y, ((area.y + area.height) * TILE) as f64);
        assert!((x - middle_of(stand).0).abs() < 1.0, "{x}");
    }
}
