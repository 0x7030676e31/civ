//! The port against values made by the TypeScript game (see `scripts/export-rewrite-data.ts`).

// A fixture that cannot be read should fail loudly, helpers included.
#![allow(clippy::unwrap_used)]

use std::{fs, path::PathBuf};

use civ_content::season::Season;
use civ_core::rng::{Rng, hash_seed, hash3};
use civ_world::{
    chunk::{CHUNK_PX, generate_chunk},
    generator::{WorldGen, classify},
    noise::Noise2D,
    vegetation::Clearing,
};
use serde_json::Value;

/// How far a floating point result may be from the TypeScript's.
const TOLERANCE: f64 = 1e-9;

fn data(name: &str) -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../docs/rewrite/data")
        .join(name)
}

fn json(name: &str) -> Value {
    serde_json::from_str(&fs::read_to_string(data(name)).unwrap()).unwrap()
}

fn number(value: &Value) -> f64 {
    value.as_f64().unwrap()
}

fn whole(value: &Value) -> i64 {
    value.as_i64().unwrap()
}

fn assert_close(actual: f64, expected: &Value, what: &str) {
    assert!(
        (actual - number(expected)).abs() <= TOLERANCE,
        "{what}: {actual} is not {expected}"
    );
}

#[test]
fn seeds_and_places_hash_the_same() {
    let fixtures = json("fixtures.json");

    for (text, expected) in fixtures["hashSeed"].as_object().unwrap() {
        assert_eq!(i64::from(hash_seed(text)), whole(expected), "hash_seed({text:?})");
    }

    for case in fixtures["hash3"].as_array().unwrap() {
        let (a, b, c) = (whole(&case["a"]), whole(&case["b"]), whole(&case["c"]));

        assert_eq!(
            i64::from(hash3(a, b, c)),
            whole(&case["result"]),
            "hash3({a}, {b}, {c})"
        );
    }
}

#[test]
fn random_streams_run_the_same() {
    for case in json("fixtures.json")["sfc32"].as_array().unwrap() {
        let mut rng = Rng::new(whole(&case["seed"]) as u32);

        for expected in case["first"].as_array().unwrap() {
            assert_eq!(rng.next_f64(), number(expected), "seed {}", case["seed"]);
        }
    }
}

#[test]
fn noise_is_the_same() {
    let fixtures = json("fixtures.json");
    let noise = Noise2D::new(whole(&fixtures["noise"]["seed"]) as u32);

    for sample in fixtures["noise"]["samples"].as_array().unwrap() {
        let (x, y) = (number(&sample["x"]), number(&sample["y"]));

        assert_close(noise.sample(x, y), &sample["simplex"], "simplex");
        assert_close(noise.fbm(x, y, 4, 0.5), &sample["fbm4"], "fbm");
        assert_close(noise.ridged(x, y, 3), &sample["ridged3"], "ridged");
    }
}

#[test]
fn worlds_have_the_same_land() {
    for world in json("fixtures.json")["worlds"].as_array().unwrap() {
        let seed = world["seed"].as_str().unwrap();
        let generator = WorldGen::new(seed);

        for point in world["points"].as_array().unwrap() {
            let fields = generator.fields(number(&point["x"]), number(&point["y"]));
            let at = format!("{seed} at {}, {}", point["x"], point["y"]);

            assert_close(fields.elevation, &point["elevation"], &format!("{at}: elevation"));
            assert_close(
                fields.temperature,
                &point["temperature"],
                &format!("{at}: temperature"),
            );
            assert_close(fields.moisture, &point["moisture"], &format!("{at}: moisture"));
            assert_close(fields.lake, &point["lake"], &format!("{at}: lake"));
            assert_close(fields.rare, &point["rare"], &format!("{at}: rare"));
            assert_close(fields.grove, &point["grove"], &format!("{at}: grove"));
            assert_eq!(classify(&fields).key(), point["biome"].as_str().unwrap(), "{at}");
        }
    }
}

/// An RGBA picture from the data folder.
fn picture(name: &str) -> Vec<u8> {
    let file = fs::File::open(data(name)).unwrap();
    let mut reader = png::Decoder::new(std::io::BufReader::new(file))
        .read_info()
        .unwrap();
    let mut bytes = vec![0; reader.output_buffer_size().unwrap()];

    reader.next_frame(&mut bytes).unwrap();

    bytes
}

fn season(name: &str) -> Season {
    Season::ALL
        .into_iter()
        .find(|season| season.name().eq_ignore_ascii_case(name))
        .unwrap()
}

#[test]
fn ground_chunks_are_the_same_pixel_for_pixel() {
    for case in json("chunks/index.json").as_array().unwrap() {
        let name = case["name"].as_str().unwrap();
        let clearings: Vec<Clearing> = case["clearings"]
            .as_array()
            .unwrap()
            .iter()
            .map(|clearing| Clearing {
                x: number(&clearing["x"]),
                y: number(&clearing["y"]),
                radius_x: number(&clearing["radiusX"]),
                radius_y: number(&clearing["radiusY"]),
            })
            .collect();
        let world = WorldGen::new(case["seed"].as_str().unwrap());
        let chunk = generate_chunk(
            &world,
            whole(&case["cx"]),
            whole(&case["cy"]),
            season(case["season"].as_str().unwrap()),
            &clearings,
        );

        let plants: Vec<Value> = chunk
            .plants
            .iter()
            .map(|plant| serde_json::json!([plant.kind.key(), plant.variant, plant.x, plant.y, plant.lift]))
            .collect();

        assert_eq!(&plants, case["plants"].as_array().unwrap(), "{name}: plants");

        let glints: Vec<i64> = chunk
            .glints
            .iter()
            .flat_map(|&(x, y)| [i64::from(x), i64::from(y)])
            .collect();
        let expected: Vec<i64> = case["glints"].as_array().unwrap().iter().map(whole).collect();

        assert_eq!(glints, expected, "{name}: glints");

        let ground = picture(&format!("chunks/{name}.png"));

        assert_eq!(ground.len(), chunk.rgba.len(), "{name}: size of the ground");

        let differing = ground.iter().zip(&chunk.rgba).filter(|(a, b)| a != b).count();

        assert_eq!(differing, 0, "{name}: ground bytes that differ");

        let maps = picture(&format!("chunks/{name}-maps.png"));

        for index in 0..(CHUNK_PX * CHUNK_PX) as usize {
            assert_eq!(chunk.rift[index], maps[index * 4], "{name}: rift at {index}");
            assert_eq!(chunk.lift[index], maps[index * 4 + 1], "{name}: lift at {index}");
        }
    }
}
