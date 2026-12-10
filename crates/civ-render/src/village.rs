//! The village as things to draw: what lies on the ground, and what stands on it.

use std::collections::BTreeSet;

use civ_content::{animal::Species, building::BuildingKind, facing::Facing, job::Job, season::Season};
use civ_core::{
    math::{lerp, smoothstep},
    rng::hash3,
};
use civ_sim::{
    Area, STEP_SECONDS, Sim, Tile,
    beasts::GrowthKind,
    districts::{centre, reach, serving},
    flux::WARD_REACH,
    frontier::{FOG_CELL, Place},
    grid::{Building, Plan, doorstep},
    heat::DISTRICT,
    people::Villager,
    rifts::{Rift, RiftKind},
    sea::{RING_SECONDS, Swimmer, Swimming},
    wildlife::{Animal, Life},
};
use civ_world::{TILE, generator::COLD, land::mountain_lift};

use crate::{
    camera::View,
    effects::Effect,
    people::Outfit,
    sprites::{Creature, GROWTH_LOOKS, Gait, Placed, Pose, STAIN_RADII, Sprite, Sprites, walk_rate},
};

/// A tile picked out.
#[derive(Debug, Clone, Copy)]
pub struct Mark {
    pub tile: Tile,
    pub colour: [u8; 4],
}

/// Where a corner of the grid shows, in art pixels: raised ground lifts it.
pub fn corner(sim: &Sim, x: i64, y: i64) -> (i64, i64) {
    (x * TILE, y * TILE - lift_at(sim, x as f64, y as f64))
}

/// How far above the foot of its plot a building's picture stands.
const FOOT_RISE: i64 = 2;
/// How far below the middle of the tile they walk on a person's feet are drawn, and how high their head is.
const FEET: i64 = 4;
/// The same for an animal's.
const HOOVES: i64 = 3;
const HEAD: i64 = 31;
/// A site shows its building this faintly when nothing is done, and this much more when all but finished.
const FAINT: f64 = 80.0;
const BUILT_UP: f64 = 150.0;

/// What is drawn flat on the ground, and what stands and can hide what is behind it.
#[derive(Debug, Default)]
pub struct Village {
    pub ground: Vec<Placed>,
    pub standing: Vec<Placed>,
    /// What is on the wing, over everything.
    pub air: Vec<Placed>,
    /// Tiles picked out with a colour, laid over the lie of the land and over all that stands on it.
    pub marks: Vec<Mark>,
}

/// Where a building on an area stands, in art pixels.
fn spot(area: Area) -> (i64, i64) {
    (
        area.x * TILE + area.width * TILE / 2,
        (area.y + area.height) * TILE - FOOT_RISE,
    )
}

/// Something that can be clicked on.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Subject {
    Person(u32),
    /// A marked beast. The other animals have nothing to tell.
    Beast(u32),
    /// An old place, by its number among them.
    Place(u32),
    Building(u32),
    Rift(u32),
}

/// The picture of a building as it is now.
fn building_picture(building: &Building) -> Placed {
    let (x, y) = spot(building.area);
    let mut placed = Placed::new(Sprite::Building(building.kind, building.facing), x, y);
    // Frames start apart, so that fires do not all flicker as one.
    placed.variant = building.id;

    // One being widened stands as it was.
    if let Some(site) = building.site.filter(|site| !site.widening) {
        placed.tint = [
            255,
            255,
            255,
            (FAINT + BUILT_UP * site.progress.clamp(0.0, 1.0)) as u8,
        ];
    }

    if building.razing.is_some() {
        placed.tint = [255, 150, 130, placed.tint[3]];
    }

    if let Some(crop) = building.crop
        && building.stands()
    {
        let stage = if crop.loads > 0 {
            2
        } else {
            u8::from(crop.growth > 0.35)
        };

        placed.sprite = Sprite::Field(stage, building.facing);
    }

    placed
}

fn add_building(village: &mut Village, building: &Building) {
    let placed = building_picture(building);

    if building.site.is_some() {
        let area = building.area;
        let (left, right) = (area.x * TILE + 1, (area.x + area.width) * TILE - 1);
        let (back, front) = (area.y * TILE + 8, (area.y + area.height) * TILE);

        for (x, y) in [(left, back), (right, back), (left, front), (right, front)] {
            village.standing.push(Placed::new(Sprite::Stake, x, y));
        }
    }

    // A field is walked over; everything else stands.
    if building.crop.is_some() {
        village.ground.push(placed);
    } else {
        village.standing.push(placed);
    }

    if let Some(fire) = building.fire {
        add_flames(village, building, fire.strength);
    }
}

/// Tongues of fire over a building, more the stronger it burns.
fn add_flames(village: &mut Village, building: &Building, strength: f64) {
    let area = building.area;
    let (left, foot) = (area.x * TILE, (area.y + area.height) * TILE - FOOT_RISE);
    let across = (area.width * TILE - 8).max(1);

    for flame in 0..2 + (strength.clamp(0.0, 1.0) * 6.0) as u32 {
        // Scattered over the walls and roof, and each in its own place for as long as it burns.
        let scatter = hash3(i64::from(building.id), i64::from(flame), 7);
        let x = left + 4 + i64::from(scatter % 1024) * across / 1024;
        let mut tongue = Placed::new(Sprite::Flame, x, foot + 1);

        tongue.lift = 2 + i64::from((scatter >> 10) % 26);
        tongue.variant = building.id + flame;
        village.standing.push(tongue);
    }
}

/// The colour of the light at an hour: white by day, dim and blue by night, easing between about sunrise and
/// sunset, and greyer under cloud.
pub fn daylight(hour: f64, (rise, set): (f64, f64), cloud: f64) -> [u8; 3] {
    let day = if hour < 12.0 {
        smoothstep(rise - 1.0, rise + 0.8, hour)
    } else {
        1.0 - smoothstep(set - 0.8, set + 1.0, hour)
    };
    let overcast = 1.0 - cloud * 0.18;

    [(110.0, 255.0), (125.0, 255.0), (185.0, 255.0)]
        .map(|(night, noon)| (lerp(night, noon, day) * overcast) as u8)
}

/// Everything built.
pub fn village(sim: &Sim, moment: Moment) -> Village {
    let mut village = Village::default();

    add_orders(&mut village, sim);
    add_rifts(&mut village, sim);

    for building in sim.grid.buildings.values() {
        add_building(&mut village, building);
    }

    for villager in sim.people.iter().filter(|villager| villager.indoors.is_none()) {
        add_person(&mut village, sim, villager, moment);
    }

    for animal in &sim.wild.animals {
        add_animal(&mut village, sim, animal, moment);
    }

    add_places(&mut village, sim, moment);
    add_growths(&mut village, sim);
    add_sea(&mut village, sim);
    add_flyers(&mut village, sim, moment);
    add_snores(&mut village, sim, moment);

    village
}

/// What has been ordered of the ground: planned paving, marked tiles, and what stands in the way.
fn add_orders(village: &mut Village, sim: &Sim) {
    let mut mark = |tile: Tile, colour| village.marks.push(Mark { tile, colour });

    for (&tile, plan) in &sim.grid.plans {
        let colour = match plan {
            Plan::Lay(_) => [251, 217, 117, 55],
            Plan::TakeUp => [220, 80, 70, 55],
        };

        mark(tile, colour);
    }

    for &tile in &sim.grid.marked {
        mark(tile, [226, 124, 64, 40]);
    }

    // Struck on the trunk or the face of the stone, and over everything, or a thick wood would hide most.
    for (&(x, y), order) in &sim.grid.orders {
        let mut cross = Placed::new(Sprite::Cross, x, y + 1);

        cross.lift =
            lift_at(sim, x as f64 / TILE as f64, y as f64 / TILE as f64) + if order.tree { 13 } else { 7 };
        village.air.push(cross);
    }
}

/// How far up the screen the ground at a spot of the world, in tiles, is pushed.
fn lift_at(sim: &Sim, x: f64, y: f64) -> i64 {
    mountain_lift(sim.terrain.world.fields(x, y).elevation)
}

/// The moment the screen shows: part of the way, from 0 to 1, between the last step of the rules and this
/// one.
#[derive(Debug, Clone, Copy)]
pub struct Moment {
    pub between: f64,
    /// Everything is shown, seen or not: for trying the game with the cloud off.
    pub revealed: bool,
}

impl Moment {
    /// The step as it stands.
    pub const NOW: Self = Self {
        between: 1.0,
        revealed: false,
    };

    /// The game's clock at this moment, for frames of animation.
    fn clock(self, sim: &Sim) -> f64 {
        sim.elapsed - (1.0 - self.between) * STEP_SECONDS
    }
}

fn person_picture(sim: &Sim, villager: &Villager, moment: Moment) -> Placed {
    let walker = &villager.walker;
    let (pose, rate) = if walker.is_moving() {
        (Pose::Walk, 18.0)
    } else if villager.is_working() {
        (Pose::Work, 10.0)
    } else {
        (Pose::Stand, 5.0)
    };
    let (at_x, at_y) = walker.shown(moment.between);
    let (x, y) = (at_x.floor() as i64, at_y.floor() as i64 + FEET);
    let mut person = Placed::new(
        Sprite::Person(Outfit::of(villager.job), pose, walker.facing),
        x,
        y,
    );

    // Frames follow the game's clock, so that everyone stops when it does.
    person.variant = (moment.clock(sim) * rate) as u32 + villager.id;
    person.lift = lift_at(sim, walker.x / TILE as f64, walker.y / TILE as f64);

    person
}

/// Little gold lights that climb about somebody who has just risen a level.
fn sparkle(person: Placed, time: f64) -> impl Iterator<Item = Placed> {
    (0..10_u32).map(move |spark| {
        let part = (time * 0.9 + f64::from(spark) * 0.37).rem_euclid(1.0);
        let across = i64::from(hash3(i64::from(spark), 3, 1) % 23) - 11;
        let mut light = Placed::new(Sprite::Dot, person.x + across, person.y);

        light.lift = person.lift + 6 + (part * 32.0) as i64;
        light.tint = [255, 224, 110, (255.0 * (1.0 - part * 0.8)) as u8];

        light
    })
}

/// Three z's, one after another, climbing from a spot.
fn snore(x: i64, y: i64, lift: i64, time: f64, whose: u32) -> impl Iterator<Item = Placed> {
    (0..3_u32).map(move |nth| {
        let part = (time * 0.35 + f64::from(nth) / 3.0 + f64::from(whose % 7) / 7.0).rem_euclid(1.0);
        let mut zed = Placed::new(Sprite::Zed, x + (part * 11.0) as i64, y);

        zed.lift = lift + (part * 18.0) as i64;
        zed.tint = [
            255,
            255,
            255,
            (libm::sin(part * std::f64::consts::PI) * 255.0) as u8,
        ];

        zed
    })
}

/// Who is asleep: over each roof with people under it at night, and over animals lying down.
fn add_snores(village: &mut Village, sim: &Sim, moment: Moment) {
    let time = moment.clock(sim);

    if sim.is_night() {
        let under: BTreeSet<u32> = sim
            .people
            .iter()
            .filter_map(|villager| villager.indoors)
            .collect();

        for building in under.iter().filter_map(|id| sim.grid.buildings.get(id)) {
            let roof = building_picture(building);
            let lift = roof.lift + building.area.height * TILE + 14;

            village.air.extend(snore(roof.x, roof.y, lift, time, building.id));
        }
    }

    for animal in &sim.wild.animals {
        if !animal.resting || animal.mark.is_some() || !matches!(animal.life, Life::Alive) {
            continue;
        }

        if let Some(picture) = animal_picture(sim, animal, moment) {
            let lift = picture.lift
                + if animal.species == Species::Mammoth {
                    38
                } else {
                    18
                };

            village
                .air
                .extend(snore(picture.x + 4, picture.y, lift, time, animal.id));
        }
    }
}

fn add_person(village: &mut Village, sim: &Sim, villager: &Villager, moment: Moment) {
    let person = person_picture(sim, villager, moment);

    village.standing.push(person);

    if villager.risen > 0.0 {
        village.air.extend(sparkle(person, moment.clock(sim)));
    }

    if let Some(load) = villager.load {
        let mut bundle = Placed::new(Sprite::Bundle(load.good), person.x, person.y);

        // Sorted with its carrier, and drawn above their head.
        bundle.lift = person.lift + HEAD;
        village.standing.push(bundle);
    }
}

/// An animal, alive or dead. What lies dead lies flat on the ground.
fn animal_picture(sim: &Sim, animal: &Animal, moment: Moment) -> Option<Placed> {
    let walker = &animal.walker;
    // Frames follow the game's clock: walking at the pace of the legs, grazing and sleeping slowly.
    let (gait, rate) = match animal.life {
        Life::Gone { .. } => return None,
        Life::Body { .. } => (Gait::Body, 0.0),
        Life::Bones { .. } => (Gait::Bones, 0.0),
        Life::Alive if walker.is_moving() => {
            let gait = match walker.facing {
                Facing::South => Gait::Coming,
                Facing::North => Gait::Going,
                Facing::West | Facing::East => Gait::Walk,
            };

            (gait, walk_rate(animal.species))
        }
        // Marked ones are utterly still when not striding: no breathing, no grazing.
        Life::Alive if animal.mark.is_some() => (Gait::Graze, 0.0),
        Life::Alive if animal.resting => (Gait::Sleep, 3.0),
        Life::Alive => (Gait::Graze, 6.0),
    };
    // Seen from before or behind there is no left or right.
    let left = walker.leftward() && !matches!(gait, Gait::Coming | Gait::Going);
    let sprite = match animal.mark {
        Some(mark) => mark
            .breed
            .map_or(Sprite::Marked(animal.species, gait, left), |breed| {
                Sprite::Great(breed, gait, left)
            }),
        None => Sprite::Animal(animal.species, gait, left),
    };
    let (at_x, at_y) = walker.shown(moment.between);
    let (x, y) = (at_x.floor() as i64, at_y.floor() as i64 + HOOVES);
    let mut placed = Placed::new(sprite, x, y);

    let still = animal.mark.is_some() && rate <= 0.0;

    // A hare's leaps are counted from its own moment, as the rules count them.
    let hopping = animal.species == Species::Hare && matches!(gait, Gait::Walk | Gait::Coming | Gait::Going);

    placed.variant = if still {
        0
    } else if hopping {
        ((moment.clock(sim) + animal.phase) * rate) as u32
    } else {
        (moment.clock(sim) * rate + animal.phase * 3.0) as u32
    };
    placed.lift = lift_at(sim, walker.x / TILE as f64, walker.y / TILE as f64);

    Some(placed)
}

fn add_animal(village: &mut Village, sim: &Sim, animal: &Animal, moment: Moment) {
    let Some(placed) = animal_picture(sim, animal, moment) else {
        return;
    };

    if animal.is_alive() {
        village.standing.push(placed);
    } else {
        village.ground.push(placed);
    }
}

/// Rings spreading on the water where something broke it.
fn ripples(sim: &Sim, swimmer: &Swimming) -> Vec<Placed> {
    swimmer
        .rings
        .iter()
        .flat_map(|&(x, y, age)| {
            let part = age / RING_SECONDS;
            let wide = if swimmer.kind == Swimmer::Whale { 1.8 } else { 1.0 };
            let alpha = (150.0 * (1.0 - part)) as u8;

            ring(
                sim,
                (x as i64, y as i64),
                (3.0 + part * 9.0) * wide,
                (0.5, false),
                [220, 244, 250, alpha],
            )
        })
        .collect()
}

/// What shows through the water, and the same come up into the air.
const SUNK: [u8; 4] = [70, 110, 150, 125];
const SURFACED: [u8; 4] = [235, 245, 255, 255];

/// A tint part of the way from sunk to surfaced.
fn rising(part: f64) -> [u8; 4] {
    std::array::from_fn(|i| {
        let (from, to) = (f64::from(SUNK[i]), f64::from(SURFACED[i]));

        (from + (to - from) * part.clamp(0.0, 1.0)) as u8
    })
}

/// The spray a whale blows, `part` of the way through the blow: drops thrown up from the blowhole, which lies
/// ahead of its middle whichever way it heads.
fn spout(swimmer: &Swimming, part: f64) -> Vec<Placed> {
    const DROPS: u32 = 26;
    let high = libm::sin((part - 0.25) / 0.55 * std::f64::consts::PI);

    if !(0.25..0.8).contains(&part) {
        return Vec::new();
    }

    let heading = f64::from(swimmer.point()) * std::f64::consts::FRAC_PI_4;
    let x = swimmer.x + libm::cos(heading) * 20.0;
    let y = swimmer.y + libm::sin(heading) * 20.0;

    (0..DROPS)
        .map(|drop| {
            let scatter = hash3(i64::from(drop), 7, 2);
            let up = f64::from(drop) / f64::from(DROPS);
            let side = f64::from(scatter % 100) / 50.0 - 1.0;
            // A column that opens out at the top and falls away a little there.
            let across = side * (1.0 + up * up * 8.0);
            let lift = high * (up * 24.0 - up * up * side.abs() * 8.0);
            let mut placed = Placed::new(Sprite::Dot, (x + across) as i64, y as i64);

            placed.lift = lift as i64;
            placed.tint = [225, 245, 255, (230.0 - up * 90.0) as u8];

            placed
        })
        .collect()
}

/// The V of white water behind something that cuts through the sea, spreading as it falls away.
fn wake(swimmer: &Swimming, time: f64) -> impl Iterator<Item = Placed> {
    let heading = f64::from(swimmer.point()) * std::f64::consts::FRAC_PI_4;
    let (along, across) = (
        (libm::cos(heading), libm::sin(heading)),
        (-libm::sin(heading), libm::cos(heading)),
    );
    let (x, y) = (swimmer.x, swimmer.y);

    (1..=9_i64).flat_map(move |step| {
        let back = step as f64 * 3.2 + 2.0;
        let spread = step as f64 * 1.3;
        // The crests drift outwards as they age.
        let drift = (time * 3.0 + step as f64 * 0.7).rem_euclid(1.0) * 0.8;

        [-1.0, 1.0].into_iter().map(move |side| {
            let out = side * (spread + drift);
            let mut spot = Placed::new(
                Sprite::Dot,
                (x - along.0 * back + across.0 * out) as i64,
                (y - along.1 * back + across.1 * out) as i64,
            );

            spot.tint = [235, 248, 252, (200.0 - step as f64 * 20.0) as u8];

            spot
        })
    })
}

/// Fish, whales and sharks: soft shapes under the water, and now and then a leap, a spout or a fin.
fn add_sea(village: &mut Village, sim: &Sim) {
    for swimmer in &sim.sea.life {
        let (x, y) = (swimmer.x as i64, swimmer.y as i64);
        let left = swimmer.leftward();
        let temperature = sim
            .terrain
            .world
            .fields(swimmer.x / TILE as f64, swimmer.y / TILE as f64)
            .temperature;

        village.ground.extend(ripples(sim, swimmer));

        // Under ice nothing shows.
        if sim.season() == Season::Winter && temperature < COLD {
            continue;
        }

        // The tail beats with the water covered, so that nothing seems to swim on the spot.
        let beat = match swimmer.kind {
            Swimmer::Fish => 0.8,
            Swimmer::Shark => 0.4,
            Swimmer::Whale => 0.2,
        };
        let mut below = Placed::new(Sprite::Swim(swimmer.kind, swimmer.point()), x, y);

        below.variant = (swimmer.travelled * beat) as u32;
        below.tint = SUNK;

        match (swimmer.kind, swimmer.up) {
            // A fish in the air has left the water.
            (Swimmer::Fish, Some(up)) => {
                let frames = Creature::FishLeap.frames();
                let mut leap = Placed::new(Sprite::Wild(Creature::FishLeap, left), x, y);

                leap.variant = ((up * f64::from(frames)) as u32).min(frames - 1);
                leap.lift = (libm::sin(up * std::f64::consts::PI) * 15.0) as i64;
                village.ground.push(leap);
            }
            // A whale comes up as it is, headed as it was, and blows.
            (Swimmer::Whale, Some(up)) => {
                below.tint = rising(libm::sin(up * std::f64::consts::PI) * 1.5);
                village.ground.push(below);
                village.air.extend(spout(swimmer, up));
            }
            // A shark's back fin cuts the water and leaves a wake behind it, along the way it swims.
            (Swimmer::Shark, _) if swimmer.finned => {
                village.ground.push(below);
                village
                    .ground
                    .push(Placed::new(Sprite::Effect(Effect::Fin(left)), x, y));
                village.ground.extend(wake(swimmer, sim.elapsed));
            }
            (Swimmer::Fish | Swimmer::Whale | Swimmer::Shark, _) => village.ground.push(below),
        }
    }
}

/// Birds crossing the sky by day, and butterflies about the camp in the warm seasons. They are only a sight.
fn add_flyers(village: &mut Village, sim: &Sim, moment: Moment) {
    if sim.is_night() || sim.sky.is_storm() {
        return;
    }

    let time = moment.clock(sim);
    let (centre_x, centre_y) = (sim.site.x * TILE, sim.site.y * TILE);

    for i in 0..5_u32 {
        let along = (time * f64::from(14 + i * 2) + f64::from(i * 260)) % 1100.0 - 550.0;
        let x = centre_x + along as i64 + i64::from(i % 2 * 24);
        let y = centre_y - 150 + i64::from(i * 62) + (libm::sin(time + f64::from(i)) * 8.0) as i64;
        let mut bird = Placed::new(Sprite::Wild(Creature::Bird, false), x, y);

        bird.variant = (time * 16.0) as u32 + i * 5;
        bird.lift = 46;
        village.air.push(bird);
    }

    if sim.season() == Season::Winter || sim.sky.is_wet() {
        return;
    }

    for i in 0..6_u32 {
        let turn = f64::from(i);
        let x = centre_x - 120 + i64::from(i * 52) + (libm::sin(time * 0.7 + turn * 2.0) * 22.0) as i64;
        let y = centre_y + 90 + (libm::cos(time * 0.9 + turn) * 20.0) as i64 - i64::from(i % 3 * 60);
        let lift = 8 + (libm::sin(time * 3.0 + turn) * 4.0) as i64;
        // Two wings: spread wide on the beat and raised together between beats.
        let open = (time * 9.0 + turn) as i64 % 2 == 0;
        let colour = [[250, 170, 60, 255], [250, 222, 90, 255], [235, 120, 190, 255]][i as usize % 3];
        let wings = if open {
            [(-2, 0), (1, 0)]
        } else {
            [(-1, 2), (0, 2)]
        };

        for (dx, up) in wings {
            let mut wing = Placed::new(Sprite::Dot, x + dx, y);

            wing.lift = lift + up;
            wing.tint = colour;
            village.air.push(wing);
        }
    }
}

fn place_picture(sim: &Sim, place: Place) -> Placed {
    let tile = place.tile;
    let mut placed = Placed::new(
        Sprite::Place(place.kind, sim.country(tile)),
        tile.x * TILE + TILE / 2,
        (tile.y + 1) * TILE + 2,
    );

    placed.lift = lift_at(sim, tile.x as f64 + 0.5, tile.y as f64 + 0.5);

    placed
}

/// The old places, once the cloud is off them.
fn add_places(village: &mut Village, sim: &Sim, moment: Moment) {
    let seen = sim
        .frontier
        .places
        .iter()
        .filter(|place| moment.revealed || sim.frontier.knows(place.tile));

    village
        .ground
        .extend(seen.map(|&place| place_picture(sim, place)));
}

/// The cloud over what a view shows of the unknown: heaps of it, one to a square, drifting a little, with the
/// gaps filled where the unknown runs deep.
pub fn cloud(sim: &Sim, view: &View, seconds: f64) -> Vec<Placed> {
    let side = FOG_CELL * TILE;
    let (right, bottom) = (
        view.left + i64::from(view.scene.0),
        view.top + i64::from(view.scene.1),
    );
    // Raised ground reaches up the screen, so cloud is drawn a good way below it too.
    let columns = view.left.div_euclid(side) - 1..=right.div_euclid(side) + 1;
    let rows = view.top.div_euclid(side) - 1..=bottom.div_euclid(side) + 2;
    let mut thick = Vec::new();
    let mut heaps = Vec::new();

    for row in rows {
        for column in columns.clone() {
            if sim.frontier.cell(column, row) {
                continue;
            }

            let deep = (-1..=1).all(|dy| (-1..=1).all(|dx| !sim.frontier.cell(column + dx, row + dy)));

            if deep {
                thick.push(Placed::new(Sprite::Thick, column * side, row * side));
            }

            let scatter = |salt| f64::from(hash3(column, row, salt) % 1000) / 1000.0;
            let sway = scatter(5) * 7.0;
            let x = (column * side + side / 2) as f64
                + (scatter(1) - 0.5) * side as f64 * 0.4
                + libm::sin(seconds * 0.17 + sway) * 7.0;
            let y = (row * side + side / 2) as f64
                + (scatter(2) - 0.5) * side as f64 * 0.4
                + libm::cos(seconds * 0.13 + sway) * 5.0;
            let mut heap = Placed::new(Sprite::Cloud, x as i64, y as i64);

            heap.variant = hash3(column, row, 3);
            // Each a little lighter or darker, so that none looks stamped from the same mould.
            let tone = 232 + (scatter(4) * 23.0) as u8;

            heap.tint = [tone, tone, 255, 255];
            heaps.push(heap);
        }
    }

    thick.extend(heaps);

    thick
}

/// What the great beasts leave lying and growing. Pines stand; the rest lies on the ground.
fn add_growths(village: &mut Village, sim: &Sim) {
    for growth in &sim.beasts.growths {
        let tile = growth.tile;
        let look = (hash3(tile.x, tile.y, 61) % u32::from(GROWTH_LOOKS)) as u8;
        let mut placed = Placed::new(
            Sprite::Growth(growth.kind, look),
            tile.x * TILE + TILE / 2,
            (tile.y + 1) * TILE - 2,
        );

        placed.lift = lift_at(sim, tile.x as f64 + 0.5, tile.y as f64 + 0.5);

        if growth.ordered {
            placed.tint = [255, 180, 120, 255];
        }

        if growth.kind == GrowthKind::Pine {
            village.standing.push(placed);
        } else {
            village.ground.push(placed);
        }
    }
}

/// What stands at the middle of something broken out: its heart, or the strangers waiting.
fn rift_pictures(sim: &Sim, rift: &Rift) -> Vec<Placed> {
    let (x, y) = middle(rift.tile);
    let lift = lift_at(sim, rift.tile.x as f64 + 0.5, rift.tile.y as f64 + 0.5);
    let mut pictures = if rift.kind.is_visit() {
        [(-1, Job::Idle), (1, Job::Hunter)]
            .map(|(side, job)| {
                let sprite = Sprite::Person(Outfit::of(job), Pose::Stand, Facing::South);
                let mut stranger = Placed::new(sprite, x + side * 7, y + 5 + side);

                stranger.variant = (sim.elapsed * 3.0) as u32 + (side + 2) as u32;

                stranger
            })
            .to_vec()
    } else {
        vec![Placed::new(Sprite::Heart(rift.kind), x, y + 7)]
    };

    raise(&mut pictures, lift);

    pictures
}

/// The pictures that are a subject, for drawing its outline. Somebody indoors is shown by where they are.
pub fn pictures(sim: &Sim, subject: Subject, moment: Moment) -> Vec<Placed> {
    let building = |id: u32| sim.grid.buildings.get(&id).map(building_picture);

    match subject {
        Subject::Person(id) => sim
            .people
            .iter()
            .find(|villager| villager.id == id)
            .and_then(|villager| match villager.indoors {
                Some(home) => building(home),
                None => Some(person_picture(sim, villager, moment)),
            })
            .into_iter()
            .collect(),
        Subject::Beast(id) => sim
            .animal(id)
            .and_then(|animal| animal_picture(sim, animal, moment))
            .into_iter()
            .collect(),
        Subject::Building(id) => building(id).into_iter().collect(),
        Subject::Place(number) => sim
            .frontier
            .places
            .get(number as usize)
            .map(|&place| place_picture(sim, place))
            .into_iter()
            .collect(),
        Subject::Rift(id) => sim
            .rift(id)
            .map_or_else(Vec::new, |rift| rift_pictures(sim, rift)),
    }
}

/// What is under a spot of the world, in art pixels: somebody out of doors, something broken out, or a
/// building, in that order, and of several the one in front. The pictures themselves are what is hit; a
/// building also answers on the ground it stands on.
pub fn subject_at(
    sim: &Sim,
    sprites: &Sprites,
    at: (f64, f64),
    seconds: f64,
    moment: Moment,
) -> Option<Subject> {
    // The depth of the front of what is under the spot, if anything of the subject is.
    let hit = |subject: Subject| {
        pictures(sim, subject, Moment::NOW)
            .into_iter()
            .filter(|&picture| sprites.covers(picture, seconds, at))
            .map(|picture| picture.y)
            .max()
    };
    let front = |subjects: Vec<Subject>| {
        subjects
            .into_iter()
            .filter_map(|subject| Some((hit(subject)?, subject)))
            .max_by_key(|&(depth, _)| depth)
            .map(|(_, subject)| subject)
    };
    // Only what is near enough to reach the spot is worth looking into.
    let near = |x: i64, y: i64| (x as f64 - at.0).abs() < 80.0 && (y as f64 - at.1).abs() < 220.0;
    let people = sim
        .people
        .iter()
        .filter(|villager| villager.indoors.is_none())
        .filter(|villager| near(villager.walker.x as i64, villager.walker.y as i64))
        .map(|villager| Subject::Person(villager.id))
        .collect();
    let beasts = sim
        .wild
        .animals
        .iter()
        .filter(|animal| near(animal.walker.x as i64, animal.walker.y as i64))
        .filter(|animal| moment.revealed || sim.frontier.knows(animal.walker.tile()))
        .map(|animal| Subject::Beast(animal.id))
        .collect();
    let places = sim
        .frontier
        .places
        .iter()
        .enumerate()
        .filter(|(_, place)| {
            near(place.tile.x * TILE, place.tile.y * TILE)
                && (moment.revealed || sim.frontier.knows(place.tile))
        })
        .map(|(number, _)| Subject::Place(number as u32))
        .collect();
    let rifts = sim
        .chaos
        .rifts
        .list
        .iter()
        .map(|rift| Subject::Rift(rift.id))
        .collect();
    let buildings = sim
        .grid
        .buildings
        .values()
        .filter(|building| {
            let (x, y) = spot(building.area);

            near(x, y)
        })
        .map(|building| Subject::Building(building.id))
        .collect();
    let ground = || {
        let tile = Tile::new(
            (at.0 / TILE as f64).floor() as i64,
            (at.1 / TILE as f64).floor() as i64,
        );

        sim.grid
            .building_at(tile)
            .map(|building| Subject::Building(building.id))
    };

    front(people)
        .or_else(|| front(beasts))
        .or_else(|| front(rifts))
        .or_else(|| front(places))
        .or_else(|| front(buildings))
        .or_else(ground)
}

/// A circle of dots on the land, about a spot in pixels. `squash` flattens it, and `dashed` leaves gaps.
fn ring(
    sim: &Sim,
    (x, y): (i64, i64),
    across: f64,
    (squash, dashed): (f64, bool),
    tint: [u8; 4],
) -> impl Iterator<Item = Placed> {
    let lift = lift_at(sim, x as f64 / TILE as f64, y as f64 / TILE as f64);
    let count = (across * 0.7) as u32;

    (0..count)
        .filter(move |step| !dashed || step / 4 % 2 == 0)
        .map(move |step| {
            let angle = std::f64::consts::TAU * f64::from(step) / f64::from(count);
            let mut dot = Placed::new(
                Sprite::Dot,
                x + (libm::cos(angle) * across) as i64,
                y + (libm::sin(angle) * across * squash) as i64,
            );

            dot.lift = lift;
            dot.tint = tint;

            dot
        })
}

/// The ring about how far something broken out reaches.
pub fn reach_ring(sim: &Sim, id: u32, tint: [u8; 4]) -> Vec<Placed> {
    sim.rift(id).map_or_else(Vec::new, |rift| {
        ring(
            sim,
            middle(rift.tile),
            rift.reach() * TILE as f64,
            (0.8, false),
            tint,
        )
        .collect()
    })
}

/// The colour of the ring about a building that serves its surroundings.
fn reach_colour(kind: BuildingKind) -> [u8; 3] {
    match kind {
        BuildingKind::Lantern => [243, 170, 81],
        BuildingKind::Signpost => [159, 196, 222],
        BuildingKind::Windmill => [233, 203, 143],
        BuildingKind::Workshop => [204, 152, 94],
        BuildingKind::Smithy => [226, 124, 64],
        BuildingKind::MarketStall => [223, 73, 157],
        _ => [199, 236, 228],
    }
}

/// How far buildings reach: the one looked at, those that serve as the one in hand would, with where that one
/// would reach, and faintly every lit ward.
pub fn reaches(sim: &Sim, looked: Option<u32>, hand: Option<(BuildingKind, Area)>) -> Vec<Placed> {
    let ward = BuildingKind::WardStone;
    let held = hand.map(|(kind, _)| kind);
    let service = held.and_then(serving).map(|(service, _)| service);
    let mut rings = Vec::new();
    let mut circle = |at: (f64, f64), radius: f64, kind: BuildingKind, alpha: u8| {
        let [r, g, b] = reach_colour(kind);
        let about = ((at.0 * TILE as f64) as i64, (at.1 * TILE as f64) as i64);

        rings.extend(ring(
            sim,
            about,
            radius * TILE as f64,
            (1.0, kind == ward),
            [r, g, b, alpha],
        ));
    };
    // A ward's ring is measured from its tile, the others from the middle of the building.
    let corner = |area: Area| (area.x as f64 + 0.5, area.y as f64 + 0.5);

    for building in sim.grid.buildings.values() {
        if !building.stands() || building.razing.is_some() {
            continue;
        }

        let chosen = looked == Some(building.id);

        if building.kind == ward {
            let alpha = if chosen || held == Some(ward) { 220 } else { 80 };

            if chosen || !building.dark {
                circle(corner(building.area), WARD_REACH, ward, alpha);
            }
        } else if let Some((does, _)) = serving(building.kind)
            && let Some(radius) = reach(building)
            && (chosen || service == Some(does))
        {
            let alpha = if chosen { 230 } else { 150 };

            circle(centre(building), radius, building.kind, alpha);
        }
    }

    if let Some((kind, area)) = hand {
        let middle = (
            area.x as f64 + area.width as f64 / 2.0,
            area.y as f64 + area.height as f64 / 2.0,
        );

        if kind == ward {
            circle(corner(area), WARD_REACH, ward, 230);
        } else if let Some((_, radius)) = serving(kind) {
            circle(middle, radius, kind, 230);
        }
    }

    rings
}

/// The size of stain nearest a reach, in tiles.
fn stain_for(radius: f64) -> u8 {
    (0..STAIN_RADII.len())
        .min_by(|&a, &b| {
            (STAIN_RADII[a] - radius)
                .abs()
                .total_cmp(&(STAIN_RADII[b] - radius).abs())
        })
        .unwrap_or(0) as u8
}

/// How long something takes to break out of the ground.
const BREAKING: f64 = 4.0;
/// The tallest a heart is drawn.
const HEART_TALL: f64 = 60.0;

/// The ground stained by a rift, `alpha` strong.
fn stain(kind: RiftKind, tile: Tile, radius: f64, alpha: f64) -> Placed {
    let (x, y) = middle(tile);
    let mut placed = Placed::new(Sprite::Stain(kind, stain_for(radius)), x, y - 3);

    placed.tint = [255, 255, 255, (alpha.clamp(0.0, 1.0) * 255.0) as u8];

    placed
}

/// Clods thrown up as it tears through, `part` of the way out of the ground.
fn burst(rift: &Rift, part: f64) -> impl Iterator<Item = Placed> {
    let (x, y) = middle(rift.tile);
    let id = i64::from(rift.id);

    (0..36_i64).filter_map(move |clod| {
        let scatter = hash3(id, clod, 17);
        // Each leaves the ground at its own moment and falls back.
        let started = f64::from(scatter % 100) / 160.0;
        let flight = (part - started) / 0.35;

        (0.0..1.0).contains(&flight).then(|| {
            let across = f64::from((scatter >> 7) % 61) - 30.0;
            let high = f64::from((scatter >> 14) % 22) + 10.0;
            let mut placed = Placed::new(Sprite::Dot, x + (across * (0.4 + flight * 0.6)) as i64, y + 7);

            placed.lift = (libm::sin(flight * std::f64::consts::PI) * high) as i64;
            placed.tint = if clod % 3 == 0 {
                [255, 214, 240, 235]
            } else {
                [88, 64, 62, 235]
            };

            placed
        })
    })
}

/// What sprouts about a rift: more the riper it is, each in its own place.
fn sprouts(rift: &Rift, shown: f64) -> impl Iterator<Item = Placed> {
    let (x, y) = middle(rift.tile);
    let reach = rift.reach();
    let kind = rift.kind;
    let id = i64::from(rift.id);

    (0..(rift.strength * 18.0 * shown) as i64).filter_map(move |sprout| {
        let scatter = hash3(id, sprout, 3);
        // A square, thinned to the circle inside it.
        let across = f64::from(scatter % 2048) / 1024.0 - 1.0;
        let down = f64::from((scatter >> 11) % 2048) / 1024.0 - 1.0;

        (across * across + down * down <= 1.0).then(|| {
            let mut placed = Placed::new(
                Sprite::Sprout(kind),
                x + (across * reach * TILE as f64 * 0.85) as i64,
                y + (down * reach * TILE as f64 * 0.68) as i64,
            );

            placed.variant = scatter >> 22;

            placed
        })
    })
}

/// The colour of the ground at a tile, from the country it lies in and the season.
fn ground_colour(sim: &Sim, tile: Tile) -> [f64; 3] {
    use civ_content::{biome::Biome as B, ground::ground};

    let colours = ground(sim.season());
    let near_camp = (tile.x - sim.site.x).pow(2) + (tile.y - sim.site.y).pow(2) < 14 * 14;

    match sim.terrain.world.biome_at(tile.x, tile.y) {
        _ if near_camp => colours.meadow,
        B::Grassland => colours.grassland,
        B::Forest => colours.forest,
        B::Taiga => colours.taiga,
        B::Tundra => colours.tundra,
        B::Steppe => colours.steppe,
        B::Desert => colours.desert,
        B::Savanna => colours.savanna,
        B::Jungle => colours.jungle,
        B::Swamp => colours.swamp,
        B::Hills | B::Mountain => colours.hills,
        B::Volcanic => colours.volcanic,
        B::Beach => colours.beach,
        B::Glacier | B::Ice | B::DeepOcean | B::Ocean | B::Shallows | B::Lake => colours.snow,
    }
}

/// The tints of soil and of grass over it for a ground colour. The pieces are grey, and give a darker colour
/// the nearer they are to black.
fn earth_tints(ground: [f64; 3]) -> ([u8; 4], [u8; 4]) {
    const SOIL: [f64; 3] = [150.0, 112.0, 82.0];

    let soil: [u8; 3] = std::array::from_fn(|i| ((ground[i] * 0.2 + SOIL[i] * 0.8) * 1.35).min(255.0) as u8);
    let grass: [u8; 3] = std::array::from_fn(|i| (ground[i] * 1.12).min(255.0) as u8);

    (
        [soil[0], soil[1], soil[2], 255],
        [grass[0], grass[1], grass[2], 255],
    )
}

/// How deep the foot of a body is sunk in the soil about it, in rows.
const FOOT_SUNK: u32 = 4;

/// The soil heaved up about what has come out of the ground, and the grass over its foot, in the colour of
/// the ground there. Behind it goes the back of the ring; the front lies over its foot.
fn earth(sim: &Sim, rift: &Rift, rising: f64) -> (Vec<Placed>, Vec<Placed>) {
    let (x, y) = middle(rift.tile);
    let (soil, grass) = earth_tints(ground_colour(sim, rift.tile));
    // The soil heaves up as the thing climbs out.
    let heaved = ((1.0 - rising) * 14.0) as u32;
    let piece = |sprite, dy: i64, tint| {
        let mut placed = Placed::new(sprite, x, y + dy);

        placed.tint = tint;
        placed.sunk = heaved;

        placed
    };
    let back = vec![piece(Sprite::Effect(Effect::Mound(false)), 7, soil)];
    let front = vec![
        piece(Sprite::Effect(Effect::Mound(true)), 11, soil),
        piece(Sprite::Effect(Effect::Blades), 12, grass),
    ];

    (back, front)
}

/// The marks of what has broken out: stained ground, things sprouting from it, its heart, and the strangers
/// waiting. What is new tears its way up: the stain spreads, clods fly, the heart rises and then the rest.
fn add_rifts(village: &mut Village, sim: &Sim) {
    for mark in &sim.chaos.rifts.stains {
        let alpha = mark.left(sim.elapsed) * 0.8;

        village
            .ground
            .push(stain(mark.kind, mark.tile, mark.radius, alpha));
    }

    for rift in &sim.chaos.rifts.list {
        let (x, y) = middle(rift.tile);
        let lift = lift_at(sim, rift.tile.x as f64 + 0.5, rift.tile.y as f64 + 0.5);
        let (from_ground, from_standing, from_air) =
            (village.ground.len(), village.standing.len(), village.air.len());
        // It bobs, so that it is noticed.
        let bob = ((sim.elapsed * 3.0) as i64 + i64::from(rift.id)) % 2;
        let mut alert = Placed::new(Sprite::Alert, x, y + 6);

        // Clear of whatever is under it: people are shorter than a heart.
        alert.lift = if rift.kind.is_visit() { 36 } else { 58 } + bob * 2;
        village.standing.push(alert);

        if rift.kind.is_visit() {
            raise(&mut village.standing[from_standing..], lift);
            village.standing.extend(rift_pictures(sim, rift));

            continue;
        }

        let out = (rift.age() / BREAKING).clamp(0.0, 1.0);
        // The stain creeps out ahead of what comes up in it.
        let spread = (out * 1.8).min(1.0);
        let alpha = (0.45 + rift.strength * 0.35) * spread;

        village
            .ground
            .push(stain(rift.kind, rift.tile, rift.reach() * spread, alpha));
        let rising = ((out - 0.2) / 0.8).clamp(0.0, 1.0);
        let (back, front) = earth(sim, rift, rising);
        let (_, grass) = earth_tints(ground_colour(sim, rift.tile));

        village.ground.extend(back);
        village.standing.extend(front);

        for sprout in sprouts(rift, ((out - 0.6) / 0.4).max(0.0)) {
            let mut tuft = Placed::new(Sprite::Effect(Effect::Tuft), sprout.x, sprout.y + 1);

            tuft.tint = grass;
            village.standing.push(sprout);
            village.standing.push(tuft);
        }

        if out < 1.0 {
            village.air.extend(burst(rift, out));
        }

        raise(&mut village.ground[from_ground..], lift);
        raise(&mut village.standing[from_standing..], lift);
        raise(&mut village.air[from_air..], lift);

        let mut heart = rift_pictures(sim, rift);

        for picture in &mut heart {
            picture.sunk = FOOT_SUNK + ((1.0 - rising) * HEART_TALL) as u32;
        }

        village.standing.extend(heart);
    }
}

/// Carries things up with the ground they are on.
fn raise(things: &mut [Placed], lift: i64) {
    for thing in things {
        thing.lift += lift;
    }
}

/// The middle of a tile, in art pixels.
fn middle(tile: Tile) -> (i64, i64) {
    (tile.x * TILE + TILE / 2, tile.y * TILE + TILE / 2)
}

/// A wash over every district that is warm or soothed: where chaos gathers.
pub fn heat(sim: &Sim) -> Vec<Placed> {
    let mut squares = Vec::new();

    for ((column, row), heat) in sim.heat.districts() {
        if heat.abs() < 0.05 {
            continue;
        }

        let colour: [u8; 3] = if heat > 0.0 {
            [223, 73, 157]
        } else {
            [116, 194, 189]
        };
        let alpha = ((0.08 + heat.abs() * 0.34) * 255.0) as u8;

        for y in 0..DISTRICT {
            for x in 0..DISTRICT {
                let mut square = Placed::new(
                    Sprite::Wash,
                    (column * DISTRICT + x) * TILE,
                    (row * DISTRICT + y) * TILE,
                );

                square.tint = [colour[0], colour[1], colour[2], alpha];
                squares.push(square);
            }
        }
    }

    squares
}

/// A building in hand: the ground it would take, tile by tile, its doorstep, and the building itself over
/// everything, mountains and all.
pub fn ghost(sim: &Sim, kind: BuildingKind, area: Area, facing: Facing, fits: bool) -> Village {
    let reached = sim.in_reach(area);
    let mut village = Village::default();

    for tile in area.tiles() {
        let fine = reached && sim.grid.can_build_on(&sim.terrain, tile, kind);
        let colour = if fine {
            [190, 235, 130, 115]
        } else {
            [220, 80, 70, 115]
        };

        village.marks.push(Mark { tile, colour });
    }

    if kind.door().is_some() {
        village.marks.push(Mark {
            tile: doorstep(kind, area, facing),
            colour: [251, 217, 117, 110],
        });
    }

    let (x, y) = spot(area);
    let mut picture = Placed::new(Sprite::Building(kind, facing), x, y);

    picture.lift = lift_at(
        sim,
        area.x as f64 + area.width as f64 / 2.0,
        (area.y + area.height) as f64,
    );
    picture.tint = if fits {
        [255, 255, 255, 190]
    } else {
        [255, 140, 140, 160]
    };
    village.air.push(picture);

    village
}
