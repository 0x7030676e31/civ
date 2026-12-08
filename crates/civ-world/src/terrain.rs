//! The colour of one pixel of ground.

use civ_content::{
    colour::{Rgb, hex},
    ground::{GroundColours, ground, rock, water},
    season::Season,
};
use civ_core::math::smoothstep;

use crate::{
    generator::{BEACH_LEVEL, COLD, FROZEN, ICE_TEMPERATURE, TEMPERATE, classify},
    sampler::SurfaceSample,
    water::{Water, water_at},
};

const FOREST_FLOOR: Rgb = hex(0x2c4a34);
/// Bare rock of volcanic country, in plates, and the lava in its cracks from the edge of a crack inwards.
const BASALT_DARK: Rgb = hex(0x5a4350);
const BASALT_LIGHT: Rgb = hex(0x86707a);
const LAVA_EDGE: Rgb = hex(0x9c3f3c);
const LAVA: Rgb = hex(0xe27c40);
const LAVA_HEART: Rgb = hex(0xfbc955);
/// The burnt earth around it.
const SCORCHED: Rgb = hex(0x94775e);
/// Width of the soft step between neighbouring climates.
const BLEND: f64 = 0.04;

/// Moves `target` the given share of the way to `other`.
pub(crate) fn mix(target: &mut Rgb, other: Rgb, amount: f64) {
    for (channel, goal) in target.iter_mut().zip(other) {
        *channel += (goal - *channel) * amount;
    }
}

/// Colours along a rising value: each one given with where it takes over.
type Bands<'a> = &'a [(f64, Rgb)];

/// Blends along moisture through a list of bands.
fn moisture_bands(moisture: f64, first: Rgb, rest: Bands) -> Rgb {
    let mut colour = first;

    for &(limit, band) in rest {
        mix(
            &mut colour,
            band,
            smoothstep(limit - BLEND, limit + BLEND, moisture),
        );
    }

    colour
}

/// The base colour from the climate, with no hard edges between kinds of country.
fn climate_colour(temperature: f64, moisture: f64, colours: &GroundColours) -> Rgb {
    let mut out = moisture_bands(moisture, colours.tundra, &[(0.55, colours.snow)]);
    let layers: [(f64, Rgb, Bands); 3] = [
        (FROZEN, colours.tundra, &[(0.38, colours.taiga)]),
        (
            COLD,
            colours.steppe,
            &[
                (0.3, colours.grassland),
                (0.52, colours.forest),
                (0.8, colours.swamp),
            ],
        ),
        (
            TEMPERATE,
            colours.desert,
            &[
                (0.32, colours.savanna),
                (0.55, colours.jungle),
                (0.85, colours.swamp),
            ],
        ),
    ];

    for (threshold, first, rest) in layers {
        let amount = smoothstep(threshold - BLEND, threshold + BLEND, temperature);

        if amount > 0.0 {
            mix(&mut out, moisture_bands(moisture, first, rest), amount);
        }
    }

    out
}

fn water_colour(body: Water, frozen: f64, grain: f64) -> Rgb {
    let Water { depth, shore } = body;
    let mut out = water::SHALLOW;

    mix(&mut out, water::MIDDLE, smoothstep(0.05, 0.45, depth));
    mix(&mut out, water::DEEP, smoothstep(0.4, 0.75, depth));
    mix(&mut out, water::ABYSS, smoothstep(0.75, 1.0, depth));

    if frozen > 0.0 {
        let mut ice = water::ICE;

        mix(&mut ice, water::ICE_SHADE, smoothstep(0.1, 0.8, depth) * 0.7);
        // Wind-blown frost lies in soft streaks across the ice.
        mix(&mut ice, water::FROST, smoothstep(0.5, 0.95, grain) * 0.45);
        mix(&mut out, ice, frozen);
        // Broken floes pile up where the ice meets open water.
        mix(&mut out, water::FROST, (1.0 - (frozen * 2.0 - 1.0).abs()) * 0.6);
    }

    if shore < 1.0 {
        let foam = if frozen > 0.5 { water::FROST } else { water::FOAM };

        mix(&mut out, foam, 0.8 * (1.0 - shore * shore));
    }

    out
}

/// Volcanic ground, which fades in: scorched earth, then basalt with lava in its cracks. The kind of country
/// is decided by sharp limits, so those are softened and roughened here.
fn volcanic(out: &mut Rgb, sample: &SurfaceSample, colours: &GroundColours) {
    let SurfaceSample {
        fields,
        variation,
        grain,
        crack,
        ..
    } = *sample;
    let rough = grain * 0.025 + variation * 0.02;
    let reach = smoothstep(0.63, 0.79, fields.rare + rough)
        * smoothstep(0.52, 0.58, fields.temperature + rough * 0.5)
        * smoothstep(0.27, 0.34, fields.elevation + rough * 0.5);

    if reach <= 0.0 {
        return;
    }

    mix(out, SCORCHED, smoothstep(0.0, 0.45, reach) * 0.8);

    let rock = smoothstep(0.35, 0.65, reach + grain * 0.12);
    let mut basalt = colours.volcanic;

    mix(&mut basalt, BASALT_LIGHT, smoothstep(0.12, 0.34, grain) * 0.5);
    mix(&mut basalt, BASALT_DARK, smoothstep(0.08, 0.36, -grain) * 0.7);
    mix(out, basalt, rock);

    // Lava shows only in the heart, brighter towards the middle of each crack.
    let molten = smoothstep(0.6, 0.9, reach);

    mix(out, LAVA_EDGE, smoothstep(0.55, 0.68, crack) * molten);
    mix(out, LAVA, smoothstep(0.76, 0.84, crack) * molten);
    mix(out, LAVA_HEART, smoothstep(0.93, 0.98, crack) * molten);
}

/// The final colour of a pixel. `lawn` is how much it belongs to tended ground about a camp, 0 to 1.
pub(crate) fn terrain_colour(sample: &SurfaceSample, lawn: f64, season: Season) -> Rgb {
    let SurfaceSample {
        fields,
        slope_x,
        slope_y,
        variation,
        grain,
        ..
    } = *sample;
    let (elevation, temperature, moisture) = (fields.elevation, fields.temperature, fields.moisture);
    let colours = ground(season);
    let biome = classify(&fields);
    let winter = season == Season::Winter;

    if let Some(body) = water_at(&fields).filter(|_| biome.def().water) {
        let all_year = 1.0 - smoothstep(ICE_TEMPERATURE - 0.008, ICE_TEMPERATURE + 0.008, temperature);
        let for_winter = if winter && elevation > 0.0 {
            1.0 - smoothstep(0.3, 0.4, temperature)
        } else {
            0.0
        };
        let frozen = all_year.max(for_winter);
        let mut out = water_colour(body, frozen, grain);
        let ripple = if variation > 0.0 {
            water::SHALLOW
        } else {
            water::DEEP
        };

        mix(&mut out, ripple, variation.abs() * 0.07 * (1.0 - frozen));

        return out;
    }

    let mut out = climate_colour(temperature, moisture, colours);

    // Sunny meadow patches. In winter that tone is drifted snow, which has no place in warm country.
    let warm_limit = if winter {
        1.0 - smoothstep(0.4, 0.5, temperature)
    } else {
        1.0
    };
    let sunny = smoothstep(0.15, 0.5, variation)
        * 0.5
        * smoothstep(0.18, 0.34, temperature)
        * smoothstep(0.24, 0.38, moisture)
        * warm_limit;

    mix(&mut out, colours.meadow, sunny);

    // Darker forest floor. It follows the smooth fields, so it never ends in a hard edge.
    let woodland = smoothstep(0.42, 0.66, moisture) * smoothstep(0.16, 0.34, temperature);
    let shaded = woodland * smoothstep(-0.45, 0.2, fields.grove);

    if !winter {
        mix(&mut out, FOREST_FLOOR, shaded * 0.24 * (1.0 - lawn));
    }

    // Settled ground is tended into an even lawn.
    mix(&mut out, colours.meadow, lawn * 0.35);
    mix(
        &mut out,
        colours.hills,
        smoothstep(0.3, 0.46, elevation) * 0.55 * smoothstep(0.2, 0.32, temperature),
    );

    // Sandy sea shores. Marshes and frozen coasts have none, and both fade, so sand never ends in a line.
    if elevation < BEACH_LEVEL + 0.02 {
        let marsh = smoothstep(0.74, 0.82, moisture) * smoothstep(0.3, 0.38, temperature);
        let sand = (1.0 - smoothstep(BEACH_LEVEL - 0.006, BEACH_LEVEL + 0.02, elevation))
            * smoothstep(0.17, 0.23, temperature)
            * (1.0 - marsh);

        mix(&mut out, colours.beach, sand);
    }

    // A damp, silty rim about lakes.
    mix(
        &mut out,
        colours.bank,
        smoothstep(-0.75, -0.15, fields.lake) * 0.9,
    );

    volcanic(&mut out, sample, colours);

    // Rock takes over on high ground and steep faces, lit from the north-west. Flat uplands stay green.
    let steepness = libm::hypot(slope_x, slope_y);
    let rockiness = smoothstep(0.575, 0.68, elevation + grain * 0.012)
        .max(smoothstep(0.014, 0.03, steepness) * smoothstep(0.46, 0.55, elevation));
    let light = slope_x * 9.0 + slope_y * 7.0 + grain * 0.12 * rockiness;

    if rockiness > 0.0 {
        let mut stone = rock::MID;

        mix(&mut stone, rock::LIGHT, smoothstep(0.08, 0.2, light));
        mix(&mut stone, rock::HIGHLIGHT, smoothstep(0.42, 0.56, light));
        mix(&mut stone, rock::SHADOW, smoothstep(0.06, 0.2, -light));

        if winter {
            mix(&mut stone, rock::SNOW, 0.35);
        }

        // Faint strata.
        if (elevation * 38.0 + grain * 1.2).floor() as i64 % 4 == 0 {
            mix(&mut stone, rock::SHADOW, 0.16);
        }

        mix(&mut out, stone, rockiness);
    }

    let snow_line = 0.88 + temperature * 0.42 - if winter { 0.2 } else { 0.0 };
    let snow = smoothstep(
        snow_line - 0.02,
        snow_line + 0.02,
        elevation + grain * 0.07 + light * 0.04,
    );

    if snow > 0.0 {
        let mut cap = rock::SNOW;

        mix(&mut cap, rock::SNOW_SHADOW, smoothstep(0.0, 0.22, -light));
        mix(&mut out, cap, snow);
    }

    // Gentle shading on ordinary ground.
    let shade = (light * 0.45).clamp(-0.12, 0.12) * (1.0 - rockiness);
    let brightness = 1.0 + shade + variation * 0.025;

    out.map(|channel| channel * brightness)
}
