//! A picture of the land, drawn by the game's own renderer without a window.

use std::path::Path;

use civ_content::season::Season;
use civ_render::{
    Quad, TextureKey,
    camera::Camera,
    ground::{Land, chunks_in, make_chunk},
    headless::Headless,
    preview as demo, scene,
    sprites::{Placed, Sprites},
};
use civ_world::{TILE, generator::WorldGen};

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
    standing: &'a [Placed],
    hidden: scene::Hidden<'a>,
    seconds: f64,
}

fn take(shot: &Shot<'_>) -> Result<(), String> {
    let mut gpu = Headless::new().ok_or("no graphics adapter")?;
    let camera = Camera::new(shot.middle.0 as f64, shot.middle.1 as f64, shot.zoom);
    let view = camera.view(SIZE.0, SIZE.1);
    let land: Vec<Land> = chunks_in(&view)
        .into_iter()
        .map(|(cx, cy)| Land::new(make_chunk(shot.seed, cx, cy, shot.season), 0))
        .collect();
    let sprites = Sprites::default();
    let (size, rgba) = sprites.atlas();

    gpu.renderer
        .upload(&gpu.device, &gpu.queue, TextureKey::Atlas, size, rgba);

    for (key, size, rgba) in land.iter().flat_map(Land::pictures) {
        gpu.renderer.upload(&gpu.device, &gpu.queue, key, size, rgba);
    }

    let mut quads: Vec<Quad> = land.iter().map(Land::quad).collect();

    quads.extend(scene::standing(
        &sprites,
        &land,
        shot.standing,
        &view,
        shot.seconds,
        shot.hidden,
    ));

    let pixels = gpu.render(&view, &quads);

    picture::save(Path::new(shot.out), SIZE, &pixels)
}

/// The preview scene on the first meadow.
pub(crate) fn preview(arguments: &[String]) -> Result<(), String> {
    let out = arguments.first().ok_or("preview needs a file to write")?;
    let seconds: f64 = arguments
        .get(1)
        .map_or(Ok(0.0), |text| text.parse())
        .map_err(|error| format!("seconds: {error}"))?;
    let zoom: u32 = arguments
        .get(2)
        .map_or(Ok(3), |text| text.parse())
        .map_err(|error| format!("zoom: {error}"))?;
    let (tile_x, tile_y) = WorldGen::new("civ").first_meadow(demo::ROOM.0, demo::ROOM.1);
    let middle = (tile_x * TILE, tile_y * TILE);

    take(&Shot {
        out,
        seed: "civ",
        middle: (middle.0, middle.1 - TILE),
        zoom,
        season: Season::Summer,
        standing: &demo::placed(middle, seconds),
        hidden: &|x, y| demo::crowds(middle, x, y),
        seconds,
    })
}

pub(crate) fn run(arguments: &[String]) -> Result<(), String> {
    let argument =
        |index: usize, otherwise: &str| arguments.get(index).map_or(otherwise, String::as_str).to_owned();
    let out = arguments.first().ok_or("shot needs a file to write")?;
    let seed = argument(1, "civ");
    let number = |index: usize, otherwise: &str| {
        argument(index, otherwise)
            .parse::<i64>()
            .map_err(|error| format!("argument {index}: {error}"))
    };
    let (tile_x, tile_y, zoom) = (number(2, "0")?, number(3, "0")?, number(4, "3")?);
    let wanted = argument(5, "summer");
    let season = Season::ALL
        .into_iter()
        .find(|season| season.name().eq_ignore_ascii_case(&wanted))
        .ok_or_else(|| format!("no season called {wanted}"))?;

    take(&Shot {
        out,
        seed: &seed,
        middle: (tile_x * TILE, tile_y * TILE),
        zoom: zoom.max(1) as u32,
        season,
        standing: &[],
        hidden: &|_, _| false,
        seconds: 0.0,
    })?;
    println!("{out}: seed {seed}, tile {tile_x},{tile_y}, {zoom}x, {wanted}");

    Ok(())
}
