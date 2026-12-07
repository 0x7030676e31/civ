//! A picture of the land, drawn by the game's own renderer without a window.

use std::{fs::File, io::BufWriter};

use civ_content::season::Season;
use civ_render::{
    TextureKey,
    camera::Camera,
    ground::{chunks_in, make_chunk, quad},
    headless::Headless,
};
use civ_world::TILE;

const SIZE: (u32, u32) = (1280, 720);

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

    let mut gpu = Headless::new().ok_or("no graphics adapter")?;
    let camera = Camera::new((tile_x * TILE) as f64, (tile_y * TILE) as f64, zoom.max(1) as u32);
    let view = camera.view(SIZE.0, SIZE.1);
    let quads: Vec<_> = chunks_in(&view)
        .into_iter()
        .map(|(cx, cy)| {
            let chunk = make_chunk(&seed, cx, cy, season);
            let key = TextureKey::Ground { epoch: 0, cx, cy };
            let quad = quad(key, &chunk);

            gpu.renderer.upload(
                &gpu.device,
                &gpu.queue,
                key,
                (quad.width, quad.height),
                &chunk.rgba,
            );

            quad
        })
        .collect();
    let pixels = gpu.render(&view, &quads);

    let file = File::create(out).map_err(|error| format!("{out}: {error}"))?;
    let mut encoder = png::Encoder::new(BufWriter::new(file), SIZE.0, SIZE.1);

    encoder.set_color(png::ColorType::Rgba);
    encoder.set_depth(png::BitDepth::Eight);
    encoder
        .write_header()
        .and_then(|mut writer| writer.write_image_data(&pixels))
        .map_err(|error| format!("{out}: {error}"))?;
    println!("{out}: seed {seed}, tile {tile_x},{tile_y}, {zoom}x, {wanted}");

    Ok(())
}
