//! The weather and the sun. The weathers that chaos brings come with chaos (milestone 4).

use civ_content::season::Season;
use civ_core::{math::smooth, rng::Rng};
use serde::{Deserialize, Serialize};

/// How quickly weather rolls in and out.
const EASING: f64 = 0.7;
/// How long a spell of weather lasts, in seconds.
const SPELL: (f64, f64) = (35.0, 90.0);
/// The share of a slowdown that is still felt on paving.
const PAVED_SHARE: f64 = 0.35;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Weather {
    Clear,
    Cloudy,
    Rain,
    Storm,
    Snow,
    Fog,
}

impl Weather {
    pub const fn name(self) -> &'static str {
        match self {
            Weather::Clear => "clear",
            Weather::Cloudy => "cloudy",
            Weather::Rain => "rain",
            Weather::Storm => "storm",
            Weather::Snow => "snow",
            Weather::Fog => "fog",
        }
    }

    /// Strengths of cloud, rain, snow, fog and storm, from 0 to 1.
    const fn strengths(self) -> [f64; 5] {
        match self {
            Weather::Clear => [0.15, 0.0, 0.0, 0.0, 0.0],
            Weather::Cloudy => [0.75, 0.0, 0.0, 0.0, 0.0],
            Weather::Rain => [0.85, 0.6, 0.0, 0.15, 0.0],
            Weather::Storm => [1.0, 1.0, 0.0, 0.2, 1.0],
            Weather::Snow => [0.8, 0.0, 0.8, 0.2, 0.0],
            Weather::Fog => [0.4, 0.0, 0.0, 1.0, 0.0],
        }
    }
}

/// How likely each weather is in a season.
const fn forecast(season: Season) -> &'static [(Weather, f64)] {
    use Weather::{Clear, Cloudy, Fog, Rain, Snow, Storm};

    match season {
        Season::Spring => &[(Clear, 4.0), (Cloudy, 3.0), (Rain, 3.0), (Storm, 1.0), (Fog, 1.0)],
        Season::Summer => &[(Clear, 7.0), (Cloudy, 2.0), (Rain, 1.0), (Storm, 1.2)],
        Season::Autumn => &[(Clear, 3.0), (Cloudy, 3.0), (Rain, 3.0), (Storm, 1.0), (Fog, 2.5)],
        Season::Winter => &[(Clear, 3.0), (Cloudy, 3.0), (Snow, 5.0), (Fog, 1.0)],
    }
}

/// The hours of sunrise and sunset in a season.
pub const fn sun(season: Season) -> (f64, f64) {
    match season {
        Season::Spring => (6.2, 19.8),
        Season::Summer => (4.6, 21.6),
        Season::Autumn => (6.8, 18.8),
        Season::Winter => (8.2, 16.6),
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Sky {
    pub weather: Weather,
    /// Seconds until the weather is looked at again.
    until_change: f64,
    /// Cloud, rain, snow, fog and storm as they are now, easing towards the weather's.
    now: [f64; 5],
    rng: Rng,
}

impl Sky {
    pub(crate) fn new(seed: u32) -> Self {
        Self {
            weather: Weather::Clear,
            until_change: 25.0,
            now: Weather::Clear.strengths(),
            rng: Rng::new(seed ^ 0x5ce7),
        }
    }

    pub(crate) fn update(&mut self, season: Season, seconds: f64) {
        self.until_change -= seconds;

        let odds = forecast(season);

        // Snow does not linger into spring.
        if self.until_change <= 0.0 || odds.iter().all(|&(weather, _)| weather != self.weather) {
            let total: f64 = odds.iter().map(|&(_, weight)| weight).sum();
            let mut roll = self.rng.range(0.0, total);

            for &(weather, weight) in odds {
                self.weather = weather;
                roll -= weight;

                if roll < 0.0 {
                    break;
                }
            }

            self.until_change = self.rng.range(SPELL.0, SPELL.1);
        }

        for (now, target) in self.now.iter_mut().zip(self.weather.strengths()) {
            *now = smooth(*now, target, EASING, seconds);
        }
    }

    pub fn cloud(&self) -> f64 {
        self.now[0]
    }

    /// How hard it is raining, from 0 to 1.
    pub fn rain(&self) -> f64 {
        self.now[1]
    }

    pub fn snow(&self) -> f64 {
        self.now[2]
    }

    pub fn fog(&self) -> f64 {
        self.now[3]
    }

    pub fn storm(&self) -> f64 {
        self.now[4]
    }

    pub fn is_wet(&self) -> bool {
        self.now[1] > 0.3
    }

    /// Everyone takes shelter.
    pub fn is_storm(&self) -> bool {
        self.now[4] > 0.5
    }

    /// Shares of their usual pace people keep on open ground and on paving.
    pub fn pace(&self, night: bool) -> (f64, f64) {
        let [_, rain, snow, fog, _] = self.now;
        let open = (1.0 - rain * 0.22 - snow * 0.42 - fog * 0.15 - if night { 0.08 } else { 0.0 }).max(0.5);

        (open, 1.0 - (1.0 - open) * PAVED_SHARE)
    }

    /// What the day panel calls it.
    pub fn title(&self, night: bool) -> (&'static str, &'static str) {
        if self.is_storm() {
            ("Storm", "Everyone takes shelter")
        } else if night {
            ("Night", "People sleep")
        } else if self.is_wet() {
            ("Rain", "Crops grow faster, and fish bite")
        } else if self.now[2] > 0.3 {
            ("Snow", "Walking is slow, less so on paving")
        } else if self.now[3] > 0.4 {
            ("Fog", "Walking is slower")
        } else {
            ("Fair weather", "A good day for work")
        }
    }
}
