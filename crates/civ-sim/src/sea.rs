//! Life in the water: fish, which cruise as shadows and now and then leap; whales, which come up to blow and
//! are only a sight; and sharks, which cruise with a fin above the water and keep fishers away from where
//! they are.

use civ_core::{
    math::smooth,
    rng::{Rng, hash_seed},
};
use civ_world::TILE;
use serde::{Deserialize, Serialize};

use crate::{Sim, Tile, walker::middle_of};

/// Fish about the camp, and how far from it they are looked for, in tiles.
const SHOAL: usize = 12;
const FISH_REACH: (i64, i64) = (44, 30);
/// The big ones, and how far for them. They want water this wide about them, in tiles.
const BIG: [Swimmer; 5] = [
    Swimmer::Whale,
    Swimmer::Whale,
    Swimmer::Shark,
    Swimmer::Shark,
    Swimmer::Shark,
];
const BIG_REACH: (i64, i64) = (80, 55);
const WIDE: i64 = 5;
/// How long a leap and a whale's surfacing take, and how far a leap carries, in pixels.
const LEAP_SECONDS: f64 = 0.9;
const LEAP_LENGTH: f64 = 24.0;
const BLOW_SECONDS: f64 = 3.0;
/// At most this many fish are out of the water at once.
const AIRBORNE: usize = 2;
/// How long the rings on the water last.
pub const RING_SECONDS: f64 = 1.2;
/// Sharks this near a fisher's spot keep fishers off the water, in tiles.
const SHARK_ALARM: f64 = 12.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub enum Swimmer {
    Fish,
    Whale,
    Shark,
}

impl Swimmer {
    /// How much water it wants about it every way, in pixels, so that no part of it lies on the shore.
    const fn berth(self) -> f64 {
        match self {
            Swimmer::Fish => 12.0,
            Swimmer::Shark => 28.0,
            Swimmer::Whale => 48.0,
        }
    }

    /// Pixels a second, how fast it swings round, and how far ahead it looks for the shore.
    const fn ways(self) -> (f64, f64, f64) {
        match self {
            Swimmer::Fish => (9.0, 3.2, 14.0),
            Swimmer::Whale => (9.0, 2.4, 40.0),
            Swimmer::Shark => (13.0, 2.4, 24.0),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Swimming {
    pub kind: Swimmer,
    pub x: f64,
    pub y: f64,
    heading: f64,
    turn: f64,
    /// How far through a leap or a blow, from 0 to 1.
    pub up: Option<f64>,
    /// Seconds until the next leap or blow, and for a shark until its fin goes down or up again.
    until: f64,
    pub finned: bool,
    /// How far it has swum, in pixels: its body flexes with it.
    pub travelled: f64,
    /// Where it last broke the water, and how long ago.
    pub rings: Vec<(f64, f64, f64)>,
}

impl Swimming {
    /// Which of eight ways it is headed: 0 to the east, then round by way of the south.
    pub fn point(&self) -> u8 {
        let eighth = std::f64::consts::FRAC_PI_4;

        (libm::floor(self.heading / eighth + 0.5) as i64).rem_euclid(8) as u8
    }

    /// Which way along the screen it is going.
    pub fn leftward(&self) -> bool {
        libm::cos(self.heading) < 0.0
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct Sea {
    pub life: Vec<Swimming>,
    rng: Rng,
}

impl Default for Sea {
    fn default() -> Self {
        Self {
            life: Vec::new(),
            rng: Rng::new(0x5ea),
        }
    }
}

impl Sea {
    /// Whether a shark is near enough to a place on the shore to keep people off the water there.
    pub fn shark_near(&self, tile: Tile) -> bool {
        let (x, y) = middle_of(tile);

        self.life.iter().any(|swimmer| {
            swimmer.kind == Swimmer::Shark
                && libm::hypot(swimmer.x - x, swimmer.y - y) < SHARK_ALARM * TILE as f64
        })
    }
}

impl Sim {
    /// Water enough at a spot of the world, in pixels, for a swimmer of a kind.
    fn open_water(&self, kind: Swimmer, x: f64, y: f64) -> bool {
        let berth = kind.berth();

        [(0.0, 0.0), (1.0, 0.0), (-1.0, 0.0), (0.0, 1.0), (0.0, -1.0)]
            .iter()
            .all(|&(dx, dy)| self.terrain.wet(x + dx * berth, y + dy * berth))
    }

    /// Whether any swimmer lies where it could not have swum to, as in a save from before the shore was
    /// minded.
    pub(crate) fn sea_stranded(&self) -> bool {
        self.sea
            .life
            .iter()
            .any(|swimmer| swimmer.up.is_none() && !self.open_water(swimmer.kind, swimmer.x, swimmer.y))
    }

    /// Whether the water about a tile is open as far as a body that size needs.
    fn roomy(&self, tile: Tile, room: i64) -> bool {
        [-room, 0, room].iter().all(|&dx| {
            [-room, 0, room]
                .iter()
                .all(|&dy| self.terrain.at(tile.moved(dx, dy)).water)
        })
    }

    fn stock_water(&mut self, kind: Swimmer, (across, down): (i64, i64), room: i64, rng: &mut Rng) -> bool {
        let home = self.site.moved(rng.int(-across, across), rng.int(-down, down));

        let (x, y) = middle_of(home);

        if !self.roomy(home, room) || !self.open_water(kind, x, y) {
            return false;
        }

        self.sea.life.push(Swimming {
            kind,
            x,
            y,
            heading: rng.range(0.0, std::f64::consts::TAU),
            turn: 0.0,
            up: None,
            until: rng.range(5.0, 40.0),
            finned: true,
            travelled: 0.0,
            rings: Vec::new(),
        });

        true
    }

    /// Puts life in the water about the camp, if there is any water. For a founding, and for saves from
    /// before.
    pub(crate) fn settle_sea(&mut self) {
        let mut rng = Rng::new(hash_seed(&self.seed) ^ 0x5ea);
        let mut fish = 0;
        let mut big = 0;

        self.sea.rng = Rng::new(hash_seed(&self.seed) ^ 0x15ea);

        for _ in 0..2500 {
            if fish == SHOAL {
                break;
            }

            fish += usize::from(self.stock_water(Swimmer::Fish, FISH_REACH, 1, &mut rng));
        }

        for _ in 0..3000 {
            let Some(&kind) = BIG.get(big) else {
                break;
            };

            big += usize::from(self.stock_water(kind, BIG_REACH, WIDE, &mut rng));
        }
    }

    pub(crate) fn run_sea(&mut self, seconds: f64) {
        let mut leaping = self
            .sea
            .life
            .iter()
            .filter(|swimmer| swimmer.kind == Swimmer::Fish && swimmer.up.is_some())
            .count();

        for index in 0..self.sea.life.len() {
            let mut swimmer = self.sea.life[index].clone();
            let (x, y) = (swimmer.x, swimmer.y);

            for ring in &mut swimmer.rings {
                ring.2 += seconds;
            }

            swimmer.rings.retain(|ring| ring.2 < RING_SECONDS);

            match swimmer.kind {
                Swimmer::Fish => {
                    if let Some(up) = swimmer.up {
                        let ahead = if swimmer.leftward() { -1.0 } else { 1.0 };

                        swimmer.x += ahead * LEAP_LENGTH / LEAP_SECONDS * seconds;
                        swimmer.up = Some(up + seconds / LEAP_SECONDS).filter(|&up| up < 1.0);

                        if swimmer.up.is_none() {
                            swimmer.rings.push((swimmer.x, swimmer.y, 0.0));
                        }

                        self.sea.life[index] = swimmer;

                        continue;
                    }

                    swimmer.until -= seconds;

                    // Only where there is water the whole way across.
                    if swimmer.until <= 0.0 && leaping < AIRBORNE {
                        let ahead = if swimmer.leftward() { -1.0 } else { 1.0 };

                        swimmer.until = self.sea.rng.range(18.0, 50.0);

                        if [0.5, 1.0, 1.3]
                            .iter()
                            .all(|share| self.open_water(Swimmer::Fish, x + ahead * LEAP_LENGTH * share, y))
                        {
                            swimmer.up = Some(0.0);
                            swimmer.rings.push((x, y, 0.0));
                            leaping += 1;
                        }
                    }
                }
                Swimmer::Whale => {
                    if let Some(up) = swimmer.up {
                        swimmer.up = Some(up + seconds / BLOW_SECONDS).filter(|&up| up < 1.0);

                        if swimmer.up.is_none() {
                            swimmer.rings.push((x, y, 0.0));
                        }
                    } else {
                        swimmer.until -= seconds;

                        if swimmer.until <= 0.0 {
                            swimmer.until = self.sea.rng.range(25.0, 70.0);
                            swimmer.up = Some(0.0);
                            swimmer.rings.push((x, y, 0.0));
                        }
                    }
                }
                Swimmer::Shark => {
                    swimmer.until -= seconds;

                    if swimmer.until <= 0.0 {
                        swimmer.finned = !swimmer.finned;
                        swimmer.until = if swimmer.finned {
                            self.sea.rng.range(6.0, 16.0)
                        } else {
                            self.sea.rng.range(3.0, 9.0)
                        };
                    }
                }
            }

            self.swim(&mut swimmer, seconds);
            self.sea.life[index] = swimmer;
        }
    }

    fn swim(&mut self, swimmer: &mut Swimming, seconds: f64) {
        let (speed, swing, look) = swimmer.kind.ways();

        if self.sea.rng.chance(seconds * 0.6) {
            swimmer.turn = self.sea.rng.range(-1.0, 1.0);
        }

        swimmer.turn = smooth(swimmer.turn, 0.0, 0.7, seconds);
        swimmer.heading += swimmer.turn * seconds;

        let (ahead_x, ahead_y) = (libm::cos(swimmer.heading), libm::sin(swimmer.heading));
        let round = if swimmer.turn >= 0.0 { swing } else { -swing };

        // Swing away from the shore well before reaching it.
        if !self.open_water(
            swimmer.kind,
            swimmer.x + ahead_x * look,
            swimmer.y + ahead_y * look,
        ) {
            swimmer.heading += round * seconds;
        }

        let pace = if swimmer.up.is_some() { speed * 0.4 } else { speed };
        let (x, y) = (
            swimmer.x + ahead_x * pace * seconds,
            swimmer.y + ahead_y * pace * seconds,
        );

        if self.open_water(swimmer.kind, x, y) {
            swimmer.travelled += pace * seconds;
            (swimmer.x, swimmer.y) = (x, y);
        } else {
            swimmer.heading += swing * seconds;
        }
    }
}
