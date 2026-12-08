//! The fields a world is made of at any spot, and the kind of country they add up to.

use civ_content::biome::Biome;
use civ_core::{
    math::{clamp01, lerp, smoothstep},
    rng::hash_seed,
};

use crate::{
    lakes::{Lakes, SHORE_REACH},
    layers::{INLAND_FLOOR, Layers},
    water::water_at,
};

pub const SEA_LEVEL: f64 = 0.0;
pub const BEACH_LEVEL: f64 = 0.035;
pub const HILL_LEVEL: f64 = 0.4;
pub const MOUNTAIN_LEVEL: f64 = 0.62;

/// Water colder than this is frozen all year.
pub const ICE_TEMPERATURE: f64 = 0.12;

/// Temperatures dividing the frozen, cold, temperate and hot climates.
pub const FROZEN: f64 = 0.14;
pub const COLD: f64 = 0.32;
pub const TEMPERATE: f64 = 0.64;

/// What the world is made of at one spot.
#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct Fields {
    /// Below 0 is sea, above 0.62 is mountain; peaks reach about 1.5.
    pub elevation: f64,
    /// 0 (frozen) to 1 (scorching).
    pub temperature: f64,
    /// 0 (arid) to 1 (drenched).
    pub moisture: f64,
    /// Tiles inside the edge of a lake; negative on dry land.
    pub lake: f64,
    /// Rare features such as volcanic ground.
    pub rare: f64,
    /// Clumping of trees: positive in woods, negative in clearings.
    pub grove: f64,
}

/// A world grown from a seed. It remembers the lakes it has worked out, so it can be moved to another thread
/// but not shared between them: each worker makes its own.
#[derive(Debug, Clone)]
pub struct WorldGen {
    seed: u32,
    layers: Layers,
    lakes: Lakes,
}

impl WorldGen {
    pub fn new(seed: &str) -> Self {
        let seed = hash_seed(seed);

        Self {
            seed,
            layers: Layers::new(seed),
            lakes: Lakes::new(seed),
        }
    }

    /// The seed as a number, from which per-place randomness is drawn.
    pub fn seed(&self) -> u32 {
        self.seed
    }

    /// The fields at a position given in tiles.
    pub fn fields(&self, x: f64, y: f64) -> Fields {
        let base = self.layers.base(x, y);
        let belt = self.mountain_belt(x, y, base.continent);
        let mut elevation = base.elevation;

        // Mountain ranges are long belts filled with sharp ridged peaks.
        if belt > 0.0 {
            let peaks = self.layers.peaks.ridged(x / 26.0, y / 26.0, 3);

            elevation += belt * (0.22 + peaks * peaks * 0.95);
        }

        let lake = self.lakes.sample(&self.layers, x, y);

        // Lakes carve the land around them down to their own level.
        if elevation > 0.0 && lake.inside > -SHORE_REACH {
            let pull = smoothstep(-SHORE_REACH, -0.3, lake.inside);
            // Inland shores stop short of beach height: sand belongs to the sea.
            let floor = (lake.level + 0.005).max(INLAND_FLOOR);

            elevation = lerp(elevation, elevation.min(floor), pull);
        }

        let climate = self.layers.temperature.fbm(x / 380.0, y / 380.0, 3, 0.5);
        // A little local weather, so that climate borders wander instead of running straight.
        let ragged = self.layers.detail.fbm(x / 21.0 + 50.0, y / 21.0, 2, 0.5) * 0.022;
        // Low ground and lake shores are damper. The extra fades in, or a line would show where it starts.
        let damp = 0.08 * (1.0 - smoothstep(0.06, 0.18, elevation))
            + 0.05 * smoothstep(-SHORE_REACH, 0.0, lake.inside);

        Fields {
            elevation,
            temperature: clamp01(0.56 + climate + ragged - (elevation - 0.2).max(0.0) * 0.35),
            moisture: clamp01(self.layers.humidity(x, y) + damp),
            lake: lake.inside,
            rare: self.layers.rare.sample(x / 90.0, y / 90.0),
            grove: self.layers.grove.fbm(x / 17.0, y / 17.0, 3, 0.5),
        }
    }

    /// How strongly a mountain range runs through here, and how tall it stands.
    fn mountain_belt(&self, x: f64, y: f64, continent: f64) -> f64 {
        let land = smoothstep(-0.05, 0.22, continent);
        let belt = smoothstep(0.68, 0.9, self.layers.range.ridged(x / 150.0, y / 150.0, 2)) * land;

        if belt <= 0.0 {
            return 0.0;
        }

        // Ranges sag into broad low saddles every so often: these are the passes.
        let stature = 0.08 + 0.92 * smoothstep(-0.42, 0.12, self.layers.saddle.sample(x / 46.0, y / 46.0));

        belt * stature
    }

    /// The kind of country in the middle of a tile.
    pub fn biome_at(&self, tile_x: i64, tile_y: i64) -> Biome {
        classify(&self.fields(tile_x as f64 + 0.5, tile_y as f64 + 0.5))
    }

    /// The first stretch of grassland found going out from the middle of the world, `half_width` tiles to
    /// either side of the tile returned and `half_height` above and below it. Somewhere open to look at.
    pub fn first_meadow(&self, half_width: i64, half_height: i64) -> (i64, i64) {
        let grass = |x, y| self.biome_at(x, y) == Biome::Grassland;
        let open = |&(x, y): &(i64, i64)| {
            (-half_height..=half_height).all(|dy| (-half_width..=half_width).all(|dx| grass(x + dx, y + dy)))
        };

        // Square rings about the middle, nearest first, a few tiles apart.
        (0..80_i64)
            .flat_map(|ring| {
                (-ring..=ring)
                    .flat_map(move |along| [(along, -ring), (along, ring), (-ring, along), (ring, along)])
            })
            .map(|(x, y)| (x * 6, y * 6))
            .find(open)
            .unwrap_or((0, 0))
    }
}

/// The kind of country that some fields add up to.
pub fn classify(fields: &Fields) -> Biome {
    let Fields {
        elevation,
        temperature,
        moisture,
        rare,
        ..
    } = *fields;

    if water_at(fields).is_some() {
        return if temperature < ICE_TEMPERATURE {
            Biome::Ice
        } else if elevation >= SEA_LEVEL {
            Biome::Lake
        } else if elevation < -0.28 {
            Biome::DeepOcean
        } else if elevation < -0.07 {
            Biome::Ocean
        } else {
            Biome::Shallows
        };
    }

    if elevation < BEACH_LEVEL {
        return if temperature < 0.2 {
            Biome::Tundra
        } else if moisture > 0.78 && temperature > 0.35 {
            Biome::Swamp
        } else {
            Biome::Beach
        };
    }

    if elevation > MOUNTAIN_LEVEL {
        return Biome::Mountain;
    }

    if rare > 0.72 && temperature > 0.55 && elevation > 0.3 {
        return Biome::Volcanic;
    }

    if elevation > HILL_LEVEL {
        return if temperature < 0.2 {
            Biome::Tundra
        } else {
            Biome::Hills
        };
    }

    climate_biome(temperature, moisture)
}

fn climate_biome(temperature: f64, moisture: f64) -> Biome {
    if temperature < FROZEN {
        return if moisture > 0.55 {
            Biome::Glacier
        } else {
            Biome::Tundra
        };
    }

    if temperature < COLD {
        return if moisture < 0.38 {
            Biome::Tundra
        } else {
            Biome::Taiga
        };
    }

    if temperature < TEMPERATE {
        return if moisture < 0.3 {
            Biome::Steppe
        } else if moisture < 0.52 {
            Biome::Grassland
        } else if moisture < 0.8 {
            Biome::Forest
        } else {
            Biome::Swamp
        };
    }

    if moisture < 0.32 {
        Biome::Desert
    } else if moisture < 0.55 {
        Biome::Savanna
    } else if moisture > 0.85 {
        Biome::Swamp
    } else {
        Biome::Jungle
    }
}
