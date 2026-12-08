//! Getting food: picking berries, fishing from the shore and working the fields.

use civ_content::{building::BuildingKind, plant::PlantKind, season::Season};
use civ_world::generator::COLD;

use crate::{
    beasts::GrowthKind,
    grid::Building,
    people::Villager,
    rifts::RiftKind,
    tiles::Tile,
    walker::{middle_of, search_outward},
    work::{Claim, Context, REACH, Task, Work, centre, glean, task},
};

const PICKING: f64 = 10.0;
const CASTING: f64 = 9.0;
const HARVESTING: f64 = 5.0;
const TENDING: f64 = 7.0;
/// How many shore spots are kept.
const SHORES: usize = 24;

/// A land tile beside water, with the water to cast into.
pub(crate) type Shore = (Tile, Tile);

pub(crate) fn forage(context: &mut Context<'_>) -> Result<Task, &'static str> {
    if let Some(task) = glean(context, &[GrowthKind::Moss, GrowthKind::Fruit]).or_else(|| reap(context)) {
        return Ok(task);
    }

    if context.season == Season::Winter {
        return Err("Nothing to pick in winter");
    }

    let found = search_outward(context.site, context.gathering_reach(), |tile| {
        let ground = context.terrain.at(tile);
        let bush = ground.plants.iter().find(|plant| {
            let at = (plant.x, plant.y);

            plant.kind == PlantKind::Bush
                && !context.grid.is_plant_removed(plant.kind, plant.x, plant.y)
                && !context.is_claimed(Claim::Plant(at))
                && !context.is_claimed(Claim::Picked(at))
        })?;
        let stand = context.stand_near(tile, true)?;

        Some(((bush.x, bush.y), stand))
    });

    found
        .map(|(bush, stand)| Task {
            look: Some((bush.0 as f64, bush.1 as f64 - 4.0)),
            ..task(Work::Pick(bush), stand, PICKING, "Picking berries")
        })
        .ok_or("No ripe bushes within reach")
}

/// A spot to pick from in a bloom held open near the camp.
fn reap(context: &mut Context<'_>) -> Option<Task> {
    let heart = context
        .rifts
        .iter()
        .find(|rift| {
            rift.anchored && rift.kind == RiftKind::Bloom && rift.away(context.site) < REACH as f64 * 1.5
        })?
        .tile;
    let around = heart.moved(context.rng.int(-2, 2), context.rng.int(-2, 2));
    let stand = context.stand_near(around, false)?;

    Some(Task {
        look: Some(middle_of(heart)),
        ..task(Work::Reap, stand, PICKING, "Gathering in the bloom")
    })
}

/// Land beside water near the camp, nearest first.
fn shores(context: &Context<'_>) -> Vec<Shore> {
    let mut found = Vec::new();

    search_outward(context.site, REACH, |tile| {
        let land = context.terrain.at(tile);

        if !land.water && !land.steep {
            let water = [(0, 1), (-1, 0), (1, 0), (0, -1)]
                .into_iter()
                .map(|(dx, dy)| tile.moved(dx, dy))
                .find(|&next| context.terrain.at(next).water);

            if let Some(water) = water {
                found.push((tile, water));
            }
        }

        (found.len() >= SHORES).then_some(())
    });

    found
}

pub(crate) fn fish(context: &mut Context<'_>) -> Result<Task, &'static str> {
    if context.shores.is_none() {
        *context.shores = Some(shores(context));
    }

    let near: Vec<Shore> = context.shores.clone().unwrap_or_default();
    let open: Vec<Shore> = near
        .iter()
        .copied()
        .filter(|&(land, water)| {
            let (x, y) = middle_of(water);
            let temperature = context.terrain.world.fields(x / 16.0, y / 16.0).temperature;
            let frozen = context.season == Season::Winter && temperature < COLD;

            !frozen && context.grid.obstacle_at(land).is_none()
        })
        .take(12)
        .collect();
    let Some(&(land, water)) = context.rng.pick(&open) else {
        return Err(if near.is_empty() {
            "No shore within reach"
        } else {
            "The water is frozen"
        });
    };

    if context.sea.shark_near(water) {
        return Err("Waiting out a shark");
    }

    Ok(Task {
        look: Some(middle_of(water)),
        ..task(Work::Cast, land, CASTING, "Fishing")
    })
}

pub(crate) fn farm(context: &mut Context<'_>, villager: &Villager) -> Result<Task, &'static str> {
    let here = villager.walker.tile();
    let fields: Vec<&Building> = context
        .grid
        .buildings
        .values()
        .filter(|building| building.crop.is_some() && building.stands())
        .collect();

    if fields.is_empty() {
        return Err("There are no fields");
    }

    let ripe = fields
        .iter()
        .filter(|field| field.crop.is_some_and(|crop| crop.loads > 0))
        .min_by_key(|field| (field.area.x - here.x).pow(2) + (field.area.y - here.y).pow(2));

    if let Some(field) = ripe {
        return Ok(Task {
            look: Some(centre(field)),
            ..task(
                Work::Harvest(field.id),
                context.stand_by(field, here),
                HARVESTING,
                "Harvesting wheat",
            )
        });
    }

    // Wheat does not grow in winter.
    if context.season == Season::Winter {
        return Err("The fields lie fallow");
    }

    let field = fields[context.rng.int(0, fields.len() as i64 - 1) as usize];

    Ok(Task {
        look: Some(centre(field)),
        ..task(
            Work::Tend(field.id),
            context.stand_by(field, here),
            TENDING,
            "Tending the wheat",
        )
    })
}

/// What one load of wheat brings in from a field: more on ground that suits it, from a half to a third over.
pub(crate) fn harvest(context: &Context<'_>, field: &Building) -> u32 {
    let fields = context
        .terrain
        .world
        .fields((field.area.x + 1) as f64, (field.area.y + 1) as f64);
    let off = libm::hypot((fields.temperature - 0.55) / 0.3, (fields.moisture - 0.5) / 0.35);
    let fit = (1.42 - off * 0.42).clamp(0.5, 1.3);

    let milled = context.grid.strength_at(
        BuildingKind::Windmill,
        Tile::new(field.area.x, field.area.y),
        1,
        context.now,
    );

    civ_core::js::round(4.0 * fit).max(1.0) as u32 + 2 * milled as u32
}
