//! Pictures of the land and the village, drawn by the game's own renderer without a window.

use std::path::Path;

use civ_content::{plant::PlantKind, season::Season};
use civ_render::{
    Quad, TextureKey,
    camera::Camera,
    ground::{Land, chunks_in, make_chunk},
    headless::Headless,
    paving::{Patch, Paving},
    scene,
    sprites::{Placed, Sprites},
    village::{Moment, Village, village},
};
use civ_sim::Sim;
use civ_world::{TILE, vegetation::Clearing};

use crate::picture;

const SIZE: (u32, u32) = (1280, 720);

/// What to take a picture of.
struct Shot<'a> {
    out: &'a str,
    seed: &'a str,
    /// The middle of the picture, in art pixels.
    middle: (i64, i64),
    zoom: u32,
    season: Season,
    clearings: &'a [Clearing],
    village: Village,
    /// Whose roads and floors are painted, if any.
    sim: Option<&'a Sim>,
    hidden: scene::Hidden<'a>,
}

fn take(shot: &Shot<'_>) -> Result<(), String> {
    let mut gpu = Headless::new().ok_or("no graphics adapter")?;
    let camera = Camera::new(shot.middle.0 as f64, shot.middle.1 as f64, shot.zoom);
    let view = camera.view(SIZE.0, SIZE.1);
    let land: Vec<Land> = chunks_in(&view)
        .into_iter()
        .map(|(cx, cy)| Land::new(make_chunk(shot.seed, cx, cy, shot.season, shot.clearings), 0))
        .collect();
    let sprites = Sprites::default();
    let (size, rgba) = sprites.atlas();

    gpu.renderer
        .upload(&gpu.device, &gpu.queue, TextureKey::Atlas, size, rgba);

    for (key, size, rgba) in land.iter().flat_map(Land::pictures) {
        gpu.renderer.upload(&gpu.device, &gpu.queue, key, size, rgba);
    }

    let flat = |thing: &Placed| sprites.quad(*thing, 0.0, 0.0);
    let mut quads: Vec<Quad> = land.iter().map(Land::quad).collect();

    if let Some(sim) = shot.sim {
        let patches = Paving::default().visible(sim, &view);

        for (key, size, rgba) in patches.iter().map(Patch::picture) {
            gpu.renderer.upload(&gpu.device, &gpu.queue, key, size, rgba);
        }

        quads.extend(patches.iter().map(Patch::quad));
    }

    quads.extend(shot.village.ground.iter().map(flat));
    quads.extend(scene::standing(
        &sprites,
        &land,
        &shot.village.standing,
        &view,
        0.0,
        shot.hidden,
    ));

    quads.extend(shot.village.air.iter().map(flat));

    let pixels = gpu.render(&view, &quads);

    picture::save(Path::new(shot.out), SIZE, &pixels)
}

fn parsed<T: std::str::FromStr>(arguments: &[String], index: usize, otherwise: T) -> Result<T, String>
where
    T::Err: std::fmt::Display,
{
    arguments.get(index).map_or(Ok(otherwise), |text| {
        text.parse()
            .map_err(|error| format!("argument {index}, {text}: {error}"))
    })
}

fn season(arguments: &[String], index: usize) -> Result<Season, String> {
    let wanted = arguments.get(index).map_or("summer", String::as_str);

    Season::ALL
        .into_iter()
        .find(|season| season.name().eq_ignore_ascii_case(wanted))
        .ok_or_else(|| format!("no season called {wanted}"))
}

/// The camp a seed founds.
pub(crate) fn camp(arguments: &[String]) -> Result<(), String> {
    let out = arguments.first().ok_or("camp needs a file to write")?;
    let seed = arguments.get(1).map_or("civ", String::as_str);
    let mut sim = Sim::new(seed);
    let seconds: f64 = parsed(arguments, 4, 0.0)?;

    while sim.elapsed < seconds {
        sim.step();
    }

    take(&Shot {
        out,
        seed,
        middle: (sim.site.x * TILE, sim.site.y * TILE),
        zoom: parsed(arguments, 2, 3)?,
        season: season(arguments, 3)?,
        clearings: sim.clearings(),
        village: village(&sim, Moment::NOW),
        sim: Some(&sim),
        hidden: &|kind: PlantKind, x, y| sim.grid.is_plant_removed(kind, x, y),
    })?;
    println!("{out}: the camp of seed {seed}");

    Ok(())
}

/// Any spot of the untouched land.
pub(crate) fn run(arguments: &[String]) -> Result<(), String> {
    let out = arguments.first().ok_or("shot needs a file to write")?;
    let seed = arguments.get(1).map_or("civ", String::as_str);
    let (tile_x, tile_y): (i64, i64) = (parsed(arguments, 2, 0)?, parsed(arguments, 3, 0)?);
    let zoom = parsed(arguments, 4, 3)?;

    take(&Shot {
        out,
        seed,
        middle: (tile_x * TILE, tile_y * TILE),
        zoom,
        season: season(arguments, 5)?,
        clearings: &[],
        village: Village::default(),
        sim: None,
        hidden: &|_, _, _| false,
    })?;
    println!("{out}: seed {seed}, tile {tile_x},{tile_y}, {zoom}x");

    Ok(())
}
