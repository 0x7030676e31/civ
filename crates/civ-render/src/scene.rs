//! Everything that stands on the ground in one frame, farthest first: plants, raised ground, and whatever
//! else the game has there.

use civ_content::{plant::PlantKind, season::Season};

use crate::{
    PLAIN, Quad,
    camera::View,
    ground::Land,
    sprites::{Placed, Sprite, Sprites},
};

/// How hard the wind blows, until there is weather.
const WIND: f64 = 0.3;
/// How far outside the view a plant's spot can be and still show.
const PLANT_REACH: (i64, i64) = (24, 40);

/// How far a plant's top is pushed just now, as the fraction of its height an oak would move. Gusts cross the
/// land, so neighbours move nearly together.
fn gust(x: i64, y: i64, seconds: f64) -> f32 {
    let phase = seconds * (1.1 + WIND * 0.9);
    let wave = libm::sin(phase + x as f64 * 0.021 + y as f64 * 0.013);

    ((wave + WIND * 0.8) * (0.006 + WIND * 0.03)) as f32
}

/// Which plants to leave out of a frame, told each one's kind and spot.
pub type Hidden<'a> = &'a dyn Fn(PlantKind, i64, i64) -> bool;

/// The quads for everything on the ground of the chunks in view. Plants that are `hidden` are left out.
pub fn standing(
    sprites: &Sprites,
    land: &[Land],
    others: &[Placed],
    view: &View,
    seconds: f64,
    hidden: Hidden<'_>,
) -> Vec<Quad> {
    let across = view.left - PLANT_REACH.0..view.left + i64::from(view.scene.0) + PLANT_REACH.0;
    let down = view.top - PLANT_REACH.1..view.top + i64::from(view.scene.1) + PLANT_REACH.1;
    // Each with the row of the world it stands on, which decides what covers what.
    let mut things: Vec<(i64, Quad)> = Vec::new();

    for piece in land {
        let season: Season = piece.chunk.season;

        for plant in &piece.chunk.plants {
            let shown_at = plant.y - plant.lift;

            if !across.contains(&plant.x) || !down.contains(&shown_at) || hidden(plant.kind, plant.x, plant.y)
            {
                continue;
            }

            let placed = Placed {
                sprite: Sprite::Plant(plant.kind, season),
                x: plant.x,
                y: plant.y,
                lift: plant.lift,
                variant: plant.variant,
                tint: PLAIN,
                sunk: 0,
            };
            let quad = sprites.quad(placed, seconds, gust(plant.x, plant.y, seconds));

            things.push((plant.y, quad));
        }

        things.extend(piece.slices());
    }

    things.extend(
        others
            .iter()
            .map(|&thing| (thing.y, sprites.quad(thing, seconds, 0.0))),
    );
    // A stable sort: things level with one another keep the order they were given in.
    things.sort_by_key(|&(depth, _)| depth);

    things.into_iter().map(|(_, quad)| quad).collect()
}
