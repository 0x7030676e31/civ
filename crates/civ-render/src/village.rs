//! The village as things to draw: what lies on the ground, and what stands on it.

use std::collections::BTreeSet;

use civ_content::{building::BuildingKind, facing::Facing, job::Job};
use civ_core::{
    math::{lerp, smoothstep},
    rng::hash3,
};
use civ_sim::{
    Area, Sim, Tile,
    grid::{Building, Plan, doorstep},
    heat::DISTRICT,
    people::Villager,
};
use civ_world::{TILE, land::mountain_lift};

use crate::sprites::{PATH_LINK, Placed, Pose, STAIN_RADII, Sprite};

/// How far above the foot of its plot a building's picture stands.
const FOOT_RISE: i64 = 2;
/// How far below the middle of the tile they walk on a person's feet are drawn, and how high their head is.
const FEET: i64 = 4;
const HEAD: i64 = 28;
/// A site shows its building this faintly when nothing is done, and this much more when all but finished.
const FAINT: f64 = 80.0;
const BUILT_UP: f64 = 150.0;

/// What is drawn flat on the ground, and what stands and can hide what is behind it.
#[derive(Debug, Default)]
pub struct Village {
    pub ground: Vec<Placed>,
    pub standing: Vec<Placed>,
}

/// Where a building on an area stands, in art pixels.
fn spot(area: Area) -> (i64, i64) {
    (
        area.x * TILE + area.width * TILE / 2,
        (area.y + area.height) * TILE - FOOT_RISE,
    )
}

/// The tiles under a campfire that stands in the middle of paving, which then runs beneath it.
fn hearth_ground(sim: &Sim) -> BTreeSet<Tile> {
    sim.grid
        .buildings
        .values()
        .filter(|building| building.kind == BuildingKind::Campfire)
        .filter(|building| {
            let area = building.area;
            let paved = (area.x - 1..=area.x + area.width)
                .flat_map(|x| [Tile::new(x, area.y - 1), Tile::new(x, area.y + area.height)])
                .filter(|tile| sim.grid.roads.contains_key(tile))
                .count();

            paved >= area.width as usize
        })
        .flat_map(|building| building.area.tiles())
        .collect()
}

/// The bits of a ground tile's neighbours that are paved: 1 north, 2 east, 4 south, 8 west.
fn joined(sim: &Sim, hearth: &BTreeSet<Tile>, tile: Tile) -> u8 {
    [(0, -1, 1), (1, 0, 2), (0, 1, 4), (-1, 0, 8)]
        .iter()
        .filter(|&&(dx, dy, _)| {
            let next = tile.moved(dx, dy);

            sim.grid.is_paved(next) || hearth.contains(&next)
        })
        .map(|&(_, _, bit)| bit)
        .sum()
}

fn add_building(village: &mut Village, building: &Building) {
    let (x, y) = spot(building.area);
    let mut placed = Placed::new(Sprite::Building(building.kind, building.facing), x, y);
    // Frames start apart, so that fires do not all flicker as one.
    placed.variant = building.id;

    if let Some(site) = building.site {
        let alpha = FAINT + BUILT_UP * site.progress.clamp(0.0, 1.0);
        let area = building.area;
        let (left, right) = (area.x * TILE + 1, (area.x + area.width) * TILE - 1);
        let (back, front) = (area.y * TILE + 8, (area.y + area.height) * TILE);

        placed.tint = [255, 255, 255, alpha as u8];

        for (x, y) in [(left, back), (right, back), (left, front), (right, front)] {
            village.standing.push(Placed::new(Sprite::Stake, x, y));
        }
    }

    if building.razing.is_some() {
        placed.tint = [255, 150, 130, placed.tint[3]];
    }

    // A field is walked over; everything else stands.
    if let Some(crop) = building.crop {
        let stage = if crop.loads > 0 {
            2
        } else {
            u8::from(crop.growth > 0.35)
        };

        if building.site.is_none() {
            placed.sprite = Sprite::Field(stage);
        }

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
pub fn village(sim: &Sim) -> Village {
    let mut village = Village::default();
    let hearth = hearth_ground(sim);
    let tiled = |sprite, tile: Tile| Placed::new(sprite, tile.x * TILE, tile.y * TILE);

    for &tile in sim.grid.floors.keys() {
        village
            .ground
            .push(tiled(Sprite::Floor(joined(sim, &hearth, tile)), tile));
    }

    for &tile in sim.grid.roads.keys().chain(&hearth) {
        village
            .ground
            .push(tiled(Sprite::Path(joined(sim, &hearth, tile)), tile));

        // Where a path goes on only diagonally, earth is laid over the corner.
        for sx in [-1, 1] {
            if sim.grid.roads.contains_key(&tile.moved(sx, 1))
                && !sim.grid.is_paved(tile.moved(sx, 0))
                && !sim.grid.is_paved(tile.moved(0, 1))
            {
                let corner = tile.moved(i64::from(sx > 0), 1);

                village.ground.push(tiled(Sprite::Path(PATH_LINK), corner));
            }
        }
    }

    add_orders(&mut village, sim);
    add_rifts(&mut village, sim);

    for building in sim.grid.buildings.values() {
        add_building(&mut village, building);
    }

    for villager in sim.people.iter().filter(|villager| villager.indoors.is_none()) {
        add_person(&mut village, sim, villager);
    }

    village
}

/// What has been ordered of the ground: planned paving, marked tiles, and what stands in the way.
fn add_orders(village: &mut Village, sim: &Sim) {
    let mut square = |tile: Tile, tint| {
        let mut square = Placed::new(Sprite::Marker, tile.x * TILE, tile.y * TILE);

        square.tint = tint;
        village.ground.push(square);
    };

    for (&tile, plan) in &sim.grid.plans {
        let tint = match plan {
            Plan::Lay(_) => [235, 200, 140, 170],
            Plan::TakeUp => [240, 130, 110, 170],
        };

        square(tile, tint);
    }

    for &tile in &sim.grid.marked {
        square(tile, [240, 120, 100, 120]);
    }

    for &(x, y) in sim.grid.orders.keys() {
        square(
            Tile::new(x.div_euclid(TILE), y.div_euclid(TILE)),
            [250, 160, 80, 120],
        );
    }
}

fn add_person(village: &mut Village, sim: &Sim, villager: &Villager) {
    let walker = &villager.walker;
    let (pose, rate) = if walker.is_moving() {
        (Pose::Walk, 9.0)
    } else if villager.is_working() {
        (Pose::Work, 7.0)
    } else {
        (Pose::Stand, 3.0)
    };
    let (x, y) = (walker.x.floor() as i64, walker.y.floor() as i64 + FEET);
    let ground = sim
        .terrain
        .world
        .fields(walker.x / TILE as f64, walker.y / TILE as f64);
    let lift = mountain_lift(ground.elevation);
    let mut person = Placed::new(Sprite::Person(villager.job, pose, walker.facing), x, y);

    // Frames follow the game's clock, so that everyone stops when it does.
    person.variant = (sim.elapsed * rate) as u32 + villager.id;
    person.lift = lift;
    village.standing.push(person);

    if let Some(load) = villager.load {
        let mut bundle = Placed::new(Sprite::Bundle(load.good), x, y);

        // Sorted with its carrier, and drawn above their head.
        bundle.lift = lift + HEAD;
        village.standing.push(bundle);
    }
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

/// The marks of what has broken out: stained ground, things sprouting from it, its heart, and the strangers
/// waiting.
fn add_rifts(village: &mut Village, sim: &Sim) {
    let stain = |kind, tile: Tile, radius, alpha: f64| {
        let (x, y) = middle(tile);
        let mut placed = Placed::new(Sprite::Stain(kind, stain_for(radius)), x, y - 3);

        placed.tint = [255, 255, 255, (alpha.clamp(0.0, 1.0) * 255.0) as u8];

        placed
    };

    for mark in &sim.chaos.rifts.stains {
        let alpha = mark.left(sim.elapsed) * 0.8;

        village
            .ground
            .push(stain(mark.kind, mark.tile, mark.radius, alpha));
    }

    for rift in &sim.chaos.rifts.list {
        let (x, y) = middle(rift.tile);
        let ground = sim
            .terrain
            .world
            .fields(rift.tile.x as f64 + 0.5, rift.tile.y as f64 + 0.5);
        let lift = mountain_lift(ground.elevation);
        let (from_ground, from_standing) = (village.ground.len(), village.standing.len());
        // It bobs, so that it is noticed.
        let bob = ((sim.elapsed * 3.0) as i64 + i64::from(rift.id)) % 2;
        let mut alert = Placed::new(Sprite::Alert, x, y + 6);

        alert.lift = 36 + bob * 2;
        village.standing.push(alert);

        if rift.kind.is_visit() {
            for (side, job) in [(-1, Job::Idle), (1, Job::Hunter)] {
                let sprite = Sprite::Person(job, Pose::Stand, Facing::South);
                let mut stranger = Placed::new(sprite, x + side * 7, y + 5 + side);

                stranger.variant = (sim.elapsed * 3.0) as u32 + (side + 2) as u32;
                village.standing.push(stranger);
            }

            raise(&mut village.standing[from_standing..], lift);

            continue;
        }

        let reach = rift.reach();

        village
            .ground
            .push(stain(rift.kind, rift.tile, reach, 0.45 + rift.strength * 0.35));

        // More sprouts the riper it is, each in its own place.
        for sprout in 0..(rift.strength * 18.0) as i64 {
            let scatter = hash3(i64::from(rift.id), sprout, 3);
            // A square, thinned to the circle inside it.
            let across = f64::from(scatter % 2048) / 1024.0 - 1.0;
            let down = f64::from((scatter >> 11) % 2048) / 1024.0 - 1.0;

            if across * across + down * down > 1.0 {
                continue;
            }

            let mut placed = Placed::new(
                Sprite::Sprout(rift.kind),
                x + (across * reach * TILE as f64 * 0.85) as i64,
                y + (down * reach * TILE as f64 * 0.68) as i64,
            );

            placed.variant = scatter >> 22;
            village.standing.push(placed);
        }

        village
            .standing
            .push(Placed::new(Sprite::Heart(rift.kind), x, y + 7));
        raise(&mut village.ground[from_ground..], lift);
        raise(&mut village.standing[from_standing..], lift);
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

/// A building about to be placed: its picture and the squares it would cover, green if it may go there and
/// red if not, with the doorstep marked.
pub fn ghost(kind: BuildingKind, area: Area, facing: Facing, fits: bool) -> Village {
    let colour: [u8; 3] = if fits { [150, 230, 120] } else { [230, 90, 90] };
    let square = |tile: Tile, tint| {
        let mut square = Placed::new(Sprite::Marker, tile.x * TILE, tile.y * TILE);

        square.tint = tint;

        square
    };
    let mut village = Village {
        ground: area
            .tiles()
            .map(|tile| square(tile, [colour[0], colour[1], colour[2], 200]))
            .collect(),
        standing: Vec::new(),
    };

    if kind.door().is_some() {
        village
            .ground
            .push(square(doorstep(kind, area, facing), [255, 235, 150, 190]));
    }

    let (x, y) = spot(area);
    let mut picture = Placed::new(Sprite::Building(kind, facing), x, y);

    picture.tint = if fits {
        [255, 255, 255, 170]
    } else {
        [255, 140, 140, 150]
    };
    village.standing.push(picture);

    village
}
