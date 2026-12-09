//! The wider world: what of it has been seen, and the old places in it. Everything unseen lies under cloud.

use std::collections::BTreeSet;

use civ_content::{biome::Biome, job::Job, place::PlaceKind, season::Season};
use civ_core::rng::{Rng, hash_seed};
use civ_world::vegetation::Clearing;
use serde::{Deserialize, Serialize};

use crate::{
    Sim, Tile, levels,
    path::{find_path, walk_cost},
    walker::middle_of,
};

/// Side of the squares the unknown is lifted in, in tiles.
pub const FOG_CELL: i64 = 8;
/// How far is seen from the founding, from a building, by somebody about their work and by one gone
/// exploring.
const START_SIGHT: f64 = 30.0;
const BUILDING_SIGHT: f64 = 14.0;
const PERSON_SIGHT: f64 = 8.0;
const SCOUT_SIGHT: f64 = 13.0;
/// Places promised to every world, by kind and how far out, so that no age is ever out of reach.
const PROMISED: [(PlaceKind, f64); 7] = [
    (PlaceKind::Ruin, 38.0),
    (PlaceKind::Camp, 34.0),
    (PlaceKind::Barrow, 58.0),
    (PlaceKind::Grove, 52.0),
    (PlaceKind::Ruin, 72.0),
    (PlaceKind::City, 90.0),
    (PlaceKind::Vault, 110.0),
];
/// Side of the country that may hold one more place, in tiles, and how many such squares out they are
/// scattered.
const SPREAD: i64 = 36;
const FARTHEST: i64 = 6;
/// The budget for asking whether somebody could get to a place.
const THERE: usize = 20_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct Place {
    pub kind: PlaceKind,
    pub tile: Tile,
}

impl Place {
    /// The ground kept free of trees about it, so that it shows.
    fn glade(self) -> Clearing {
        let (x, y) = middle_of(self.tile);

        Clearing {
            x,
            y: y + 6.0,
            radius_x: 40.0,
            radius_y: 38.0,
        }
    }
}

#[derive(Debug, Default, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct Frontier {
    /// The squares that have been seen.
    seen: BTreeSet<(i64, i64)>,
    pub places: Vec<Place>,
    /// The places word has already come of.
    noticed: BTreeSet<usize>,
}

impl Frontier {
    /// Whether the square at a column and row of squares has been seen.
    pub fn cell(&self, column: i64, row: i64) -> bool {
        self.seen.contains(&(column, row))
    }

    pub fn knows(&self, tile: Tile) -> bool {
        self.cell(tile.x.div_euclid(FOG_CELL), tile.y.div_euclid(FOG_CELL))
    }

    /// Lifts the cloud about a tile. Says whether anything new came into sight.
    pub(crate) fn reveal(&mut self, tile: Tile, radius: f64) -> bool {
        let reach = (radius / FOG_CELL as f64).ceil() as i64 + 1;
        let (column, row) = (tile.x.div_euclid(FOG_CELL), tile.y.div_euclid(FOG_CELL));
        let mut fresh = false;

        for dy in -reach..=reach {
            for dx in -reach..=reach {
                let middle = |cell: i64| (cell * FOG_CELL + FOG_CELL / 2) as f64;
                let away = libm::hypot(
                    middle(column + dx) - tile.x as f64,
                    middle(row + dy) - tile.y as f64,
                );

                if away <= radius {
                    fresh |= self.seen.insert((column + dx, row + dy));
                }
            }
        }

        fresh
    }
}

fn apart(a: Tile, b: Tile) -> f64 {
    libm::hypot((a.x - b.x) as f64, (a.y - b.y) as f64)
}

impl Sim {
    fn standable(&self, tile: Tile) -> bool {
        self.terrain.at(tile).level && walk_cost(&self.grid, &self.terrain)(tile).is_some()
    }

    /// A spot about so far from the camp that a person can actually get to.
    fn reachable(&self, rng: &mut Rng, distance: f64) -> Option<Tile> {
        let mut tried = 0;

        for attempt in 0..90 {
            if tried == 6 {
                break;
            }

            let angle = rng.range(0.0, std::f64::consts::TAU);
            let away = rng.range(distance - 4.0, distance + 6.0 + f64::from(attempt) * 0.2);
            let tile = self.site.moved(
                libm::floor(libm::cos(angle) * away + 0.5) as i64,
                libm::floor(libm::sin(angle) * away + 0.5) as i64,
            );

            if self.standable(tile) {
                tried += 1;

                if find_path(self.site, tile, walk_cost(&self.grid, &self.terrain), THERE).is_some() {
                    return Some(tile);
                }
            }
        }

        None
    }

    /// Everything worth finding in a world, grown from its seed.
    fn scatter_places(&self) -> Vec<Place> {
        let mut rng = Rng::new(hash_seed(&format!("{}:sites", self.seed)));
        let mut places: Vec<Place> = PROMISED
            .iter()
            .filter_map(|&(kind, distance)| {
                self.reachable(&mut rng, distance)
                    .map(|tile| Place { kind, tile })
            })
            .collect();
        let common = [
            PlaceKind::Ruin,
            PlaceKind::Camp,
            PlaceKind::Camp,
            PlaceKind::Stones,
            PlaceKind::Stones,
            PlaceKind::Barrow,
            PlaceKind::Grove,
        ];
        // The farthest country holds the great places.
        let great = [PlaceKind::City, PlaceKind::City, PlaceKind::Vault];

        for row in -FARTHEST..=FARTHEST {
            for column in -FARTHEST..=FARTHEST {
                let mut own = Rng::new(hash_seed(&format!("{}:site:{column},{row}", self.seed)));
                let out = libm::hypot(column as f64, row as f64);

                if out < 1.9 || !own.chance(0.3) {
                    continue;
                }

                let far = out >= 2.4 && own.chance(0.35);
                let tile = self.site.moved(
                    column * SPREAD + own.int(-12, 12),
                    row * SPREAD + own.int(-12, 12),
                );

                // Only what lies on open ground: whether it can be reached shows when somebody tries.
                if self.standable(tile) {
                    let kinds: &[PlaceKind] = if far { &great } else { &common };

                    if let Some(&kind) = own.pick(kinds) {
                        places.push(Place { kind, tile });
                    }
                }
            }
        }

        places
    }

    /// Finds the world's places, clears the trees about them and sees what a founding sees. For a founding,
    /// and for saves from before there was cloud.
    pub(crate) fn settle_frontier(&mut self) {
        if self.frontier.places.is_empty() {
            self.frontier.places = self.scatter_places();
            self.frontier.reveal(self.site, START_SIGHT);
        }

        for place in &self.frontier.places {
            self.terrain.clear(place.glade());
        }

        self.look();
    }

    /// Lifts the cloud about everything built and everyone out of doors.
    pub(crate) fn look(&mut self) {
        for building in self.grid.buildings.values() {
            self.frontier
                .reveal(Tile::new(building.area.x, building.area.y), BUILDING_SIGHT);
        }

        for index in 0..self.people.len() {
            let villager = &self.people[index];
            let (tile, scout) = (villager.walker.tile(), villager.job == Job::Explorer);
            let practised = f64::from((villager.level(levels::cap(self.age)) - 1) / levels::SIGHT);
            let sight = if scout {
                SCOUT_SIGHT + practised
            } else {
                PERSON_SIGHT
            };

            if self.frontier.reveal(tile, sight) && scout {
                self.notice(tile, sight);
            }
        }
    }

    /// Word of places that have just come into sight.
    fn notice(&mut self, from: Tile, sight: f64) {
        let found: Vec<usize> = self
            .frontier
            .places
            .iter()
            .enumerate()
            .filter(|(index, place)| {
                apart(place.tile, from) <= sight + FOG_CELL as f64
                    && !self.frontier.noticed.contains(index)
                    && self.frontier.knows(place.tile)
            })
            .map(|(index, _)| index)
            .collect();

        for index in found {
            let name = self.frontier.places[index].kind.def().name;

            self.frontier.noticed.insert(index);
            self.tell(format!("Something has been sighted: {name}."), false);
        }
    }

    /// The unseen place nearest a tile has its cloud lifted, if there is one. Returns what it is and where.
    pub(crate) fn glimpse(&mut self, from: Tile) -> Option<Place> {
        let unseen = self
            .frontier
            .places
            .iter()
            .filter(|place| !self.frontier.knows(place.tile))
            .min_by(|a, b| apart(a.tile, from).total_cmp(&apart(b.tile, from)))
            .copied()?;

        self.frontier.reveal(unseen.tile, 10.0);

        Some(unseen)
    }

    /// The look of the country about a place, which says how weathered and overgrown it is.
    pub fn country(&self, tile: Tile) -> Country {
        match self.terrain.world.biome_at(tile.x, tile.y) {
            Biome::Tundra | Biome::Taiga | Biome::Glacier | Biome::Ice | Biome::Mountain => Country::Cold,
            // Bare ground, where nothing leafy would grow about old stones.
            Biome::Desert | Biome::Savanna | Biome::Steppe | Biome::Beach | Biome::Volcanic => Country::Arid,
            Biome::Jungle | Biome::Swamp | Biome::Lake | Biome::Shallows => Country::Wet,
            // Snow lies on the mild country in winter.
            Biome::Grassland | Biome::Forest | Biome::Hills | Biome::Ocean | Biome::DeepOcean => {
                if self.season() == Season::Winter {
                    Country::Cold
                } else {
                    Country::Temperate
                }
            }
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Country {
    Temperate,
    Arid,
    Cold,
    Wet,
}
