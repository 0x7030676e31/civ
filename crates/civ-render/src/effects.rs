//! What moves in the air and on the water, and what gives light: cloud shadows, fog, rain, snow, falling
//! leaves, fireflies, waves, glints, foam and lamps. Everything is worked out afresh from the time, so
//! nothing is remembered between frames, and each particle keeps its place in the world however the camera
//! moves.

use std::f64::consts::{PI, TAU};

use civ_content::{building::BuildingKind, season::Season};
use civ_core::rng::{hash01, hash3};
use civ_sim::{Sim, Tile, rifts::RiftKind, wildlife::Life};
use civ_world::{TILE, generator::COLD, land::mountain_lift};

use crate::{
    camera::View,
    picture::Image,
    sprites::{Placed, Sprite},
};

/// The sides of the squares of cloud shadow and of mist, which repeat without a seam.
pub const SHEET: u32 = 256;
/// How far the lights there are pictures of reach, in art pixels.
const GLOW_RADII: [i64; 4] = [10, 24, 48, 80];

/// A picture painted by the program for these effects.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Effect {
    /// A drop of rain, and the ring where one lands.
    Streak,
    Splash,
    Leaf,
    /// A short crest of water.
    Wave,
    /// Soil heaved up about something that has come out of the ground, grey so that it can be tinted to the
    /// ground there: the half behind it and the half in front.
    Mound(bool),
    /// Blades of grass over the foot of it, and a single small tuft.
    Blades,
    Tuft,
    /// A shark's back fin, which leans back from the way it swims: `true` for leftward.
    Fin(bool),
    /// A round pool of light, falling off in steps.
    Glow(u8),
    /// Soft drifting shapes: thin ones for the shadows of clouds, thick ones for fog.
    Shade,
    Mist,
}

impl Effect {
    pub(crate) fn all() -> impl Iterator<Item = Self> {
        [
            Self::Streak,
            Self::Splash,
            Self::Leaf,
            Self::Wave,
            Self::Fin(false),
            Self::Fin(true),
            Self::Mound(false),
            Self::Mound(true),
            Self::Blades,
            Self::Tuft,
            Self::Shade,
            Self::Mist,
        ]
        .into_iter()
        .chain((0..GLOW_RADII.len() as u8).map(Self::Glow))
    }

    /// The pixel that stands on the thing's spot.
    pub(crate) fn anchor(self) -> (i64, i64) {
        match self {
            Self::Streak => (1, 7),
            Self::Splash => (3, 1),
            Self::Leaf => (2, 1),
            Self::Wave => (5, 1),
            Self::Fin(_) => (6, 11),
            Self::Mound(_) => (MOUND.0 / 2, MOUND.1 / 2),
            Self::Blades => (BLADES.0 / 2, BLADES.1 - 2),
            Self::Tuft => (4, 7),
            Self::Glow(size) => {
                let radius = GLOW_RADII[usize::from(size)];

                (radius, radius)
            }
            Self::Shade | Self::Mist => (0, 0),
        }
    }

    pub(crate) fn paint(self) -> Image {
        match self {
            Self::Streak => white((3, 8), |x, y| {
                // Slanted a pixel over its length, brightest at the foot.
                let column = u32::from(y > 3);

                if x == column { 50 + y as u8 * 28 } else { 0 }
            }),
            Self::Splash => white((7, 3), |x, y| match (x, y) {
                (2..=4, 0 | 2) => 170,
                (0 | 6, 1) => 255,
                (1 | 5, 0..=2) => 120,
                _ => 0,
            }),
            Self::Leaf => white((4, 3), |x, y| {
                if matches!((x, y), (1 | 2, _) | (0 | 3, 1)) {
                    255
                } else {
                    0
                }
            }),
            Self::Wave => white((10, 3), |x, y| match (x, y) {
                (3..=6, 0) => 220,
                (1 | 2 | 7 | 8, 1) => 190,
                (0 | 9, 2) => 120,
                _ => 0,
            }),
            Self::Fin(left) => fin(left),
            Self::Mound(front) => mound(front),
            Self::Blades => blades(BLADES, 12, 4),
            Self::Tuft => blades((9, 8), 3, 3),
            Self::Glow(size) => {
                let radius = GLOW_RADII[usize::from(size)] as u32;

                white((radius * 2, radius * 2), |x, y| {
                    let (dx, dy) = (
                        f64::from(x) + 0.5 - f64::from(radius),
                        f64::from(y) + 0.5 - f64::from(radius),
                    );
                    let away = libm::hypot(dx, dy) / f64::from(radius);
                    let strength = libm::pow((1.0 - away).max(0.0), 1.4);

                    (libm::floor(strength * 12.0 + 0.5) * 21.25) as u8
                })
            }
            Self::Shade => drift(23, 0.52, 0.2),
            Self::Mist => drift(11, 0.25, 0.55),
        }
    }
}

/// The sizes of the pieces of ground.
const MOUND: (i64, i64) = (52, 22);
const BLADES: (i64, i64) = (46, 14);

/// A picture of grey values, with an alpha for each, from a function of the pixel.
fn grey((width, height): (i64, i64), pixel: impl Fn(i64, i64) -> Option<u8>) -> Image {
    let mut rgba = vec![0_u8; (width * height * 4) as usize];

    for y in 0..height {
        for x in 0..width {
            if let Some(level) = pixel(x, y) {
                let at = ((y * width + x) * 4) as usize;

                rgba[at..at + 4].copy_from_slice(&[level, level, level, 255]);
            }
        }
    }

    Image {
        width: width as u32,
        height: height as u32,
        rgba,
    }
}

/// Lumps of soil heaped in a ring, one half of it: lit from the upper left, outlined, and no two alike.
fn mound(front: bool) -> Image {
    let (middle, rise) = ((MOUND.0 / 2) as f64, (MOUND.1 / 2) as f64);
    let mut lumps: Vec<(f64, f64, f64, f64)> = (0..24_i64)
        .map(|nth| {
            let part = (nth as f64 + hash01(nth, 1, 41) * 0.8) / 24.0;
            // One half of the ring: the front runs from east round by south to west.
            let turn = (if front { 0.0 } else { PI }) + part * PI;
            let (across, deep) = (19.0 + hash01(nth, 2, 41) * 3.0, 5.5 + hash01(nth, 3, 41) * 2.0);
            let size = 2.4 + hash01(nth, 4, 41) * 2.4;

            (
                middle + libm::cos(turn) * across,
                rise + libm::sin(turn) * deep,
                size * (0.9 + hash01(nth, 5, 41) * 0.5),
                size * 0.72,
            )
        })
        .collect();

    // Behind the foot the ground is broken up all the way in, and not only at the rim.
    if !front {
        lumps.extend((0..14_i64).map(|nth| {
            let turn = PI + hash01(nth, 6, 41) * PI;
            let within = 0.25 + hash01(nth, 7, 41) * 0.65;
            let size = 2.0 + hash01(nth, 8, 41) * 2.0;

            (
                middle + libm::cos(turn) * 19.0 * within,
                rise + libm::sin(turn) * 6.0 * within,
                size * 1.2,
                size * 0.8,
            )
        }));
    }

    // Farther ones first, so that nearer ones lie over them.
    lumps.sort_by(|a, b| a.1.total_cmp(&b.1));

    let level = |x: i64, y: i64| -> Option<u8> {
        lumps.iter().rev().find_map(|&(cx, cy, rx, ry)| {
            let (dx, dy) = ((x as f64 + 0.5 - cx) / rx, (y as f64 + 0.5 - cy) / ry);

            (dx * dx + dy * dy <= 1.0).then(|| {
                // How much it faces the light.
                let lit = 0.5 - f64::midpoint(dx * 0.55, dy * 0.85);

                [88, 134, 184, 226][(lit * 4.0).clamp(0.0, 3.0) as usize]
            })
        })
    };

    grey(MOUND, |x, y| {
        level(x, y).or_else(|| {
            [(1, 0), (-1, 0), (0, 1), (0, -1)]
                .into_iter()
                .any(|(dx, dy)| level(x + dx, y + dy).is_some())
                .then_some(34)
        })
    })
}

/// Blades of grass along a line, which lean this way and that and are lighter at the tip.
fn blades((width, height): (i64, i64), count: i64, tallest: i64) -> Image {
    let mut level = vec![None::<u8>; (width * height) as usize];

    for nth in 0..count {
        let across = (nth as f64 + 0.5) / count as f64;
        let x = (across * (width - 6) as f64) as i64 + 3 + (hash01(nth, 1, 43) * 3.0) as i64 - 1;
        // The line bows a little: the middle is nearer the viewer.
        let base = height - 2 - (libm::sin(across * PI) * 2.0) as i64;
        let high = 2 + (hash01(nth, 2, 43) * tallest as f64) as i64;
        let lean = (hash01(nth, 3, 43) * 4.0 - 2.0) as i64;

        for row in 0..high {
            let part = row as f64 / high as f64;
            let at = (x + (part * part * lean as f64) as i64, base - row);

            if (0..width).contains(&at.0) && (0..height).contains(&at.1) {
                let shade = [120, 176, 220, 255][(part * 3.99) as usize];

                level[(at.1 * width + at.0) as usize] = Some(shade);
            }
        }
    }

    grey((width, height), |x, y| level[(y * width + x) as usize])
}

/// A dorsal fin, light along its leading edge and dark at the foot, outlined, with water gathered at its
/// foot.
fn fin(left: bool) -> Image {
    const ROWS: [&str; 10] = [
        "...ll......",
        "...lll.....",
        "..llll.....",
        "..llmm.....",
        ".llmmm.....",
        ".llmmmm....",
        "llmmmmmm...",
        "llmmmmmmm..",
        "lmmmmmmmmd.",
        "mmmmmmmdddd",
    ];
    // Padded, so that the outline and the foam have room.
    let (width, height) = (13_u32, 13_u32);
    let at = |x: i64, y: i64| -> Option<[u8; 4]> {
        let column = if left { 10 - (x - 1) } else { x - 1 };
        let row = ROWS.get(usize::try_from(y - 1).ok()?)?;
        let letter = row.as_bytes().get(usize::try_from(column).ok()?)?;

        match letter {
            b'l' => Some([0x7c, 0x8c, 0xa2, 255]),
            b'm' => Some([0x56, 0x64, 0x7a, 255]),
            b'd' => Some([0x42, 0x4e, 0x60, 255]),
            _ => None,
        }
    };
    let mut rgba = vec![0_u8; (width * height * 4) as usize];

    for y in 0..i64::from(height) {
        for x in 0..i64::from(width) {
            let colour = at(x, y).or_else(|| {
                let beside = [(1, 0), (-1, 0), (0, 1), (0, -1)]
                    .into_iter()
                    .any(|(dx, dy)| at(x + dx, y + dy).is_some());

                if beside {
                    Some([0x33, 0x19, 0x2f, 255])
                } else if y == 11 && (2..=10).contains(&x) {
                    Some([235, 248, 252, 150])
                } else {
                    None
                }
            });

            if let Some(colour) = colour {
                let from = ((y as u32 * width + x as u32) * 4) as usize;

                rgba[from..from + 4].copy_from_slice(&colour);
            }
        }
    }

    Image { width, height, rgba }
}

/// A white picture with the alpha a function gives each pixel.
fn white((width, height): (u32, u32), alpha: impl Fn(u32, u32) -> u8) -> Image {
    let rgba = (0..height)
        .flat_map(|y| (0..width).map(move |x| (x, y)))
        .flat_map(|(x, y)| [255, 255, 255, alpha(x, y)])
        .collect();

    Image { width, height, rgba }
}

/// Soft noise that repeats: shown only where it is above `from`, whole `softness` higher.
fn drift(seed: i64, from: f64, softness: f64) -> Image {
    // Lattices that divide the square evenly come round to where they began.
    let noise = |x: u32, y: u32, cell: u32| {
        let across = SHEET / cell;
        let at = |column: u32, row: u32| {
            hash01(
                i64::from(column % across),
                i64::from(row % across),
                seed + i64::from(cell),
            )
        };
        let (column, row) = (x / cell, y / cell);
        let ease = |part: f64| part * part * (3.0 - 2.0 * part);
        let (u, v) = (
            ease(f64::from(x % cell) / f64::from(cell)),
            ease(f64::from(y % cell) / f64::from(cell)),
        );
        let top = at(column, row) * (1.0 - u) + at(column + 1, row) * u;
        let low = at(column, row + 1) * (1.0 - u) + at(column + 1, row + 1) * u;

        top * (1.0 - v) + low * v
    };

    white((SHEET, SHEET), |x, y| {
        let value = noise(x, y, 64) * 0.6 + noise(x, y, 32) * 0.27 + noise(x, y, 16) * 0.13;

        (((value - from) / softness).clamp(0.0, 1.0) * 255.0) as u8
    })
}

/// What these effects add to the picture of a moment.
#[derive(Debug, Default)]
pub struct Air {
    /// Lies on the water, under everything that stands.
    pub water: Vec<Placed>,
    /// Hangs over everything.
    pub over: Vec<Placed>,
    /// Pictures of light, for the dark.
    pub glows: Vec<Placed>,
    /// The sky's light, with any lightning.
    pub ambient: [u8; 3],
}

/// The moment being drawn.
struct Frame<'a> {
    sim: &'a Sim,
    view: &'a View,
    seconds: f64,
    /// From 0 at night to 1 in plain daylight.
    sunlight: f64,
}

impl Frame<'_> {
    /// Calls back for particles fixed to a grid of squares over the world, wherever the view is. A part of a
    /// particle to a square is the chance of one more.
    fn over_world(&self, cell: i64, each: f64, mut visit: impl FnMut(&dyn Fn(i64) -> f64, f64, f64)) {
        if each <= 0.0 {
            return;
        }

        let columns =
            self.view.left.div_euclid(cell) - 1..=(self.view.left + i64::from(self.view.scene.0)) / cell + 1;

        for column in columns {
            let rows = self.view.top.div_euclid(cell) - 1
                ..=(self.view.top + i64::from(self.view.scene.1)) / cell + 1;

            for row in rows {
                let count = libm::floor(each + hash01(column, row, 977)) as i64;

                for nth in 0..count {
                    let id = i64::from(hash3(column, row, nth));

                    visit(
                        &|salt| hash01(id, salt, 31),
                        (column * cell) as f64,
                        (row * cell) as f64,
                    );
                }
            }
        }
    }
}

fn placed(effect: Effect, x: f64, y: f64, tint: [u8; 3], alpha: f64) -> Placed {
    speck(Sprite::Effect(effect), x, y, tint, alpha)
}

fn speck(sprite: Sprite, x: f64, y: f64, [red, green, blue]: [u8; 3], alpha: f64) -> Placed {
    let mut thing = Placed::new(sprite, libm::floor(x) as i64, libm::floor(y) as i64);

    thing.tint = [red, green, blue, (alpha.clamp(0.0, 1.0) * 255.0) as u8];

    thing
}

/// Sheets of soft noise laid edge to edge over the view, sliding by `offset`.
fn sheets(
    frame: &Frame<'_>,
    out: &mut Vec<Placed>,
    effect: Effect,
    (dx, dy): (f64, f64),
    tint: [u8; 3],
    alpha: f64,
) {
    if alpha <= 0.02 {
        return;
    }

    let side = i64::from(SHEET);
    let (dx, dy) = (libm::floor(dx) as i64, libm::floor(dy) as i64);
    let first = |edge: i64, shift: i64| (edge - shift).div_euclid(side);
    let across = first(frame.view.left, dx)..=first(frame.view.left + i64::from(frame.view.scene.0), dx);

    for column in across {
        for row in first(frame.view.top, dy)..=first(frame.view.top + i64::from(frame.view.scene.1), dy) {
            let (x, y) = ((column * side + dx) as f64, (row * side + dy) as f64);

            out.push(placed(effect, x, y, tint, alpha));
        }
    }
}

/// Waves that roll across open water, glints on it by day, and foam where it meets the land. Water is found a
/// tile at a time and only looked at closely where something is to go, and the wider the view the fewer tiles
/// are looked at, so that the cost does not grow with it.
fn water(frame: &Frame<'_>, air: &mut Air) {
    let sim = frame.sim;
    let wet = |x: f64, y: f64| sim.terrain.wet(x, y);
    let wet_tile = |x: i64, y: i64| sim.terrain.wet_tile(Tile::new(x, y));
    let frozen = |x: f64, y: f64| {
        sim.season() == Season::Winter
            && sim
                .terrain
                .world
                .fields(x / TILE as f64, y / TILE as f64)
                .temperature
                < COLD
    };
    let (time, light) = (frame.seconds, 0.35 + frame.sunlight * 0.65);
    let view = frame.view;
    let stride = match view.scene.0 {
        0..=800 => 1,
        801..=1400 => 2,
        _ => 4,
    };
    let (first_x, first_y) = (view.left.div_euclid(TILE), view.top.div_euclid(TILE));
    let (last_x, last_y) = (
        (view.left + i64::from(view.scene.0)) / TILE + 1,
        (view.top + i64::from(view.scene.1)) / TILE + 1,
    );
    // Each look stands for this many tiles.
    let share = f64::from(stride * stride);

    for ty in (first_y..=last_y).step_by(stride as usize) {
        for tx in (first_x..=last_x).step_by(stride as usize) {
            if !wet_tile(tx, ty) {
                continue;
            }

            let side: [(i32, i32); 4] = [(1, 0), (-1, 0), (0, 1), (0, -1)];
            let dry = side
                .into_iter()
                .find(|&(dx, dy)| !wet_tile(tx + i64::from(dx), ty + i64::from(dy)));
            let (left, top) = ((tx * TILE) as f64, (ty * TILE) as f64);
            let roll = |salt: i64| hash01(tx, ty, salt);

            if let Some((dx, dy)) = dry {
                // Foam runs up to the sand and draws back.
                if stride <= 2 {
                    let along = roll(1) * 12.0 + 2.0;
                    let (x, y) = (
                        left + 8.0 + f64::from(dx) * 8.0 + f64::from(dy.abs()) * (along - 8.0),
                        top + 8.0 + f64::from(dy) * 8.0 + f64::from(dx.abs()) * (along - 8.0),
                    );
                    let reach = 0.5 + 0.5 * libm::sin(time * 1.4 + (left + top) * 0.045);
                    let (fx, fy) = (
                        x - f64::from(dx) * (1.0 + (1.0 - reach) * 5.0),
                        y - f64::from(dy) * (1.0 + (1.0 - reach) * 5.0),
                    );

                    if wet(fx, fy) && !frozen(fx, fy) {
                        let alpha = (0.25 + reach * 0.5) * light;

                        air.water.push(speck(Sprite::Dot, fx, fy, [240, 250, 252], alpha));
                        air.water.push(speck(
                            Sprite::Dot,
                            fx + f64::from(dy.abs()) * 2.0,
                            fy + f64::from(dx.abs()) * 2.0,
                            [240, 250, 252],
                            alpha * 0.6,
                        ));
                    }
                }

                continue;
            }

            // Only well out on the water, so that no crest rides up the beach.
            if roll(2) < 0.22 * share {
                let part = (time * (0.16 + roll(4) * 0.1) + roll(5)).rem_euclid(1.0);
                let (x, y) = (
                    left + roll(3) * TILE as f64 + part * 9.0,
                    top + roll(6) * TILE as f64,
                );

                if wet(x, y) && !frozen(x, y) {
                    let alpha = libm::sin(part * PI) * 0.4 * light;

                    air.water.push(placed(Effect::Wave, x, y, [215, 245, 250], alpha));
                }
            }

            let pulse = libm::sin(time * (1.2 + roll(7)) + roll(8) * TAU);

            if pulse > 0.9 && frame.sunlight > 0.5 && roll(9) < 0.35 * share {
                let (x, y) = (left + roll(10) * TILE as f64, top + roll(11) * TILE as f64);

                if wet(x, y) && !frozen(x, y) {
                    air.water
                        .push(speck(Sprite::Dot, x, y, [255, 255, 240], (pulse - 0.9) * 10.0));
                }
            }
        }
    }
}

/// How the wind blows: distance carried so far is the time by this.
fn wind(frame: &Frame<'_>) -> f64 {
    let sky = &frame.sim.sky;

    0.15 + sky.rain() * 0.4 + sky.storm() * 0.45
}

/// The sides of the squares rain and snow are scattered in, and leaves.
const DROPS: f64 = 96.0;
const LEAVES: f64 = 150.0;

fn rain(frame: &Frame<'_>, air: &mut Air) {
    let rain = frame.sim.sky.rain();
    let (time, blown) = (frame.seconds, frame.seconds * wind(frame));

    frame.over_world(DROPS as i64, rain * 15.0, |roll, left, top| {
        let fall = (roll(1) * DROPS + time * (300.0 + roll(2) * 130.0)).rem_euclid(DROPS);
        let x = left + (roll(3) * DROPS + blown * 40.0 + fall * 0.25).rem_euclid(DROPS);

        air.over.push(placed(
            Effect::Streak,
            x,
            top + fall,
            [191, 216, 240],
            0.5 + roll(4) * 0.45,
        ));
    });

    frame.over_world(DROPS as i64, rain * 1.2, |roll, left, top| {
        let life = time * 2.4 + roll(5);
        let round = libm::floor(life) as i64;
        let x = left + hash01(round, 1, (roll(6) * 1e6) as i64) * DROPS;
        let y = top + hash01(round, 2, (roll(7) * 1e6) as i64) * DROPS;
        let part = life - round as f64;
        let ring = placed(Effect::Splash, x, y, [207, 230, 246], 0.6 * (1.0 - part));

        air.over.push(ring);
    });
}

fn snow(frame: &Frame<'_>, air: &mut Air) {
    let (time, blown) = (frame.seconds, frame.seconds * wind(frame));

    frame.over_world(DROPS as i64, frame.sim.sky.snow() * 9.0, |roll, left, top| {
        let depth = 0.5 + roll(1) * 0.8;
        let fall = (roll(2) * DROPS + time * 24.0 * depth).rem_euclid(DROPS);
        let sway = libm::sin(time * (0.5 + depth * 0.6) + roll(5) * 7.0) * 7.0;
        let x = left + (roll(3) * DROPS + sway + blown * 38.0 * depth).rem_euclid(DROPS);

        air.over.push(speck(
            Sprite::Dot,
            x,
            top + fall,
            [255, 255, 255],
            0.55 + depth * 0.3,
        ));
    });
}

/// Falling leaves in autumn and blossom in spring, livelier in wind.
fn foliage(frame: &Frame<'_>, air: &mut Air) {
    let colours: &[[u8; 3]] = match frame.sim.season() {
        Season::Autumn => &[[223, 139, 55], [191, 91, 47], [242, 188, 76]],
        Season::Spring => &[[241, 180, 189], [252, 223, 225]],
        Season::Summer | Season::Winter => return,
    };
    let (time, blown) = (frame.seconds, frame.seconds * wind(frame));

    frame.over_world(LEAVES as i64, 0.9, |roll, left, top| {
        let phase = roll(5) * 7.0;
        let travel = roll(2) * LEAVES + time * (7.0 + roll(1) * 8.0) + blown * 36.0;
        let fall = roll(4) * LEAVES + time * (7.0 + roll(3) * 8.0);
        let x = left + (travel + libm::sin(time * 1.3 + phase) * 7.0).rem_euclid(LEAVES);
        let y = top + (fall + libm::cos(time * 1.1 + phase) * 4.0).rem_euclid(LEAVES);
        let colour = colours[(roll(6) * colours.len() as f64) as usize % colours.len()];

        air.over.push(placed(Effect::Leaf, x, y, colour, 0.95));
    });
}

/// Fireflies on warm, dry nights.
fn fireflies(frame: &Frame<'_>, air: &mut Air) {
    let warm = matches!(frame.sim.season(), Season::Spring | Season::Summer);
    let dark = (1.0 - frame.sunlight * 2.0).max(0.0) * (1.0 - frame.sim.sky.rain());
    let time = frame.seconds;

    if !warm || dark <= 0.05 {
        return;
    }

    frame.over_world(150, 1.2, |roll, left, top| {
        let phase = roll(3) * 40.0;
        let x = left + roll(1) * 150.0 + libm::sin(time * 0.35 + phase) * 18.0;
        let y = top + roll(2) * 150.0 + libm::cos(time * 0.27 + phase * 3.0) * 13.0;
        let blink = libm::sin(time * 1.1 + phase * 5.0).max(0.0);
        let alpha = dark * blink * blink;

        if alpha > 0.03 {
            air.over.push(speck(Sprite::Dot, x, y, [232, 255, 138], alpha));
            air.glows
                .push(placed(Effect::Glow(0), x, y, [232, 255, 138], alpha * 0.7));
        }
    });
}

/// The light of one lamp: where, how far, what colour, and how much it wavers.
type Lamp = (f64, f64, u8, [u8; 3], f64);

fn building_lamps(sim: &Sim) -> impl Iterator<Item = Lamp> {
    use BuildingKind as Kind;

    sim.grid.buildings.values().flat_map(|building| {
        let area = building.area;
        let x = (area.x * TILE) as f64 + (area.width * TILE) as f64 / 2.0;
        let foot = ((area.y + area.height) * TILE) as f64;
        let fire = building.fire.map(|_| (x, foot - 18.0, 3, [255, 138, 60], 1.6));
        let own = building.stands().then(|| match building.kind {
            Kind::Campfire => Some((x, foot - 14.0, 3, [255, 176, 90], 1.2)),
            Kind::Lantern => Some((x, foot - 22.0, 2, [255, 200, 110], 0.5)),
            Kind::WardStone => Some((x, foot - 14.0, 2, [159, 224, 255], 0.2)),
            Kind::FluxVault | Kind::FluxAltar | Kind::FluxJar => {
                Some((x, foot - 12.0, 1, [232, 106, 216], 0.3))
            }
            // A window, or a flap with a fire behind it.
            _ if building.kind.def().category == civ_content::building::Category::Homes => {
                Some((x, foot - 10.0, 1, [255, 190, 110], 0.3))
            }
            _ => None,
        });

        fire.into_iter().chain(own.flatten())
    })
}

fn rift_colour(kind: RiftKind) -> [u8; 3] {
    match kind {
        RiftKind::Leak => [232, 106, 216],
        RiftKind::Embers => [255, 138, 60],
        RiftKind::Whispers => [159, 208, 255],
        RiftKind::Blight => [138, 128, 144],
        RiftKind::TimePocket => [216, 232, 255],
        RiftKind::Bloom => [255, 201, 122],
        RiftKind::Hollow => [200, 104, 216],
        RiftKind::Echo => [143, 224, 216],
        RiftKind::Silence => [106, 106, 128],
        RiftKind::Strangers => [255, 200, 120],
    }
}

/// Everything that gives light once it is dark: fires, windows, lamps, what has broken out and the eyes of
/// marked beasts.
fn lamps(frame: &Frame<'_>, air: &mut Air, night: f64) {
    let sim = frame.sim;
    let lift = |x: f64, y: f64| {
        mountain_lift(
            sim.terrain
                .world
                .fields(x / TILE as f64, y / TILE as f64)
                .elevation,
        ) as f64
    };
    let rifts = sim.chaos.rifts.list.iter().map(|rift| {
        let (x, y) = (
            (rift.tile.x * TILE + TILE / 2) as f64,
            (rift.tile.y * TILE + TILE / 2) as f64,
        );
        let size = if rift.strength > 0.5 { 3 } else { 2 };

        (x, y - lift(x, y) - 10.0, size, rift_colour(rift.kind), 0.25)
    });
    let eyes = sim
        .wild
        .animals
        .iter()
        .filter(|animal| animal.mark.is_some() && matches!(animal.life, Life::Alive))
        .map(|animal| {
            let (x, y) = (animal.walker.x, animal.walker.y);

            (x, y - lift(x, y) - 16.0, 0, [255, 74, 176], 0.0)
        });
    let margin = GLOW_RADII[GLOW_RADII.len() - 1] as f64;
    let view = frame.view;
    let seen = |x: f64, y: f64| {
        x > view.left as f64 - margin
            && x < (view.left + i64::from(view.scene.0)) as f64 + margin
            && y > view.top as f64 - margin
            && y < (view.top + i64::from(view.scene.1)) as f64 + margin
    };

    for (index, (x, y, size, colour, flicker)) in building_lamps(sim).chain(rifts).chain(eyes).enumerate() {
        if !seen(x, y) {
            continue;
        }

        // A slow, slight breathing: fires should glow, not strobe.
        let waver = libm::sin(frame.seconds * 1.9 + index as f64) * 0.06
            + libm::sin(frame.seconds * 3.3 + index as f64 * 7.0) * 0.04;
        let alpha = night * (0.85 + waver * flicker);

        air.glows.push(placed(Effect::Glow(size), x, y, colour, alpha));
    }
}

/// How bright a flash of lightning is just now, from 0 to 1. Storms strike every few seconds.
fn lightning(frame: &Frame<'_>) -> f64 {
    if frame.sim.sky.storm() <= 0.6 {
        return 0.0;
    }

    let second = libm::floor(frame.seconds);

    if hash01(second as i64, 5, 9) < 0.14 {
        libm::exp(-(frame.seconds - second) * 7.0)
    } else {
        0.0
    }
}

/// The effects of a moment. `daylight` is the sky's light on everything.
pub fn air(sim: &Sim, view: &View, seconds: f64, daylight: [u8; 3]) -> Air {
    let brightness = daylight.iter().map(|&part| f64::from(part)).sum::<f64>() / 765.0;
    let night = ((0.92 - brightness) / 0.45).clamp(0.0, 1.0);
    let frame = Frame {
        sim,
        view,
        seconds,
        sunlight: 1.0 - night,
    };
    let flash = lightning(&frame);
    let mut air = Air {
        ambient: daylight.map(|part| (f64::from(part) + flash * 190.0).min(255.0) as u8),
        ..Air::default()
    };
    let sky = &sim.sky;
    let (cloud, fog) = (sky.cloud(), sky.fog());
    let blown = seconds * wind(&frame);

    water(&frame, &mut air);
    sheets(
        &frame,
        &mut air.over,
        Effect::Shade,
        (seconds * 7.0 + blown * 22.0, seconds * 3.0),
        [24, 32, 64],
        frame.sunlight * (0.1 + cloud * 0.17) * (1.0 - fog * 0.6),
    );
    foliage(&frame, &mut air);
    sheets(
        &frame,
        &mut air.over,
        Effect::Mist,
        (seconds * 8.0, 0.0),
        [216, 226, 234],
        fog * (0.25 + frame.sunlight * 0.45),
    );
    rain(&frame, &mut air);
    snow(&frame, &mut air);
    fireflies(&frame, &mut air);

    if night > 0.02 {
        lamps(&frame, &mut air, night);
    }

    air
}
