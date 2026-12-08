//! Days and seasons. Time is counted in seconds of play at speed 1 since the founding.

use civ_content::season::Season;

pub const DAY_SECONDS: f64 = 300.0;
pub const DAYS_PER_SEASON: u32 = 3;
/// The settlement is founded in the morning.
pub const FIRST_HOUR: f64 = 7.0;
/// Days at the start in which little can go wrong.
pub const GRACE_DAYS: u32 = 3;

/// The day shown to the player, starting at 1. It turns over at midnight.
pub fn day_number(seconds: f64) -> u32 {
    (seconds / DAY_SECONDS + FIRST_HOUR / 24.0).floor() as u32 + 1
}

/// The hour of the day, from 0 up to 24.
pub fn hour(seconds: f64) -> f64 {
    (seconds / DAY_SECONDS * 24.0 + FIRST_HOUR) % 24.0
}

pub fn season_at(seconds: f64) -> Season {
    let passed = (day_number(seconds) - 1) / DAYS_PER_SEASON;

    Season::ALL[passed as usize % Season::ALL.len()]
}

/// Which day of its season this is, starting at 1.
pub fn season_day(seconds: f64) -> u32 {
    (day_number(seconds) - 1) % DAYS_PER_SEASON + 1
}

pub fn grace_days_left(seconds: f64) -> u32 {
    (GRACE_DAYS + 1).saturating_sub(day_number(seconds))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_day_turns_at_midnight_and_the_season_every_third_day() {
        assert_eq!((day_number(0.0), season_at(0.0)), (1, Season::Spring));
        assert!((hour(0.0) - 7.0).abs() < 1e-9);

        // Seventeen hours after founding it is midnight.
        let midnight = 17.0 / 24.0 * DAY_SECONDS;

        assert_eq!(day_number(midnight - 0.1), 1);
        assert_eq!(day_number(midnight + 0.1), 2);
        assert_eq!(season_at(midnight + 2.0 * DAY_SECONDS + 0.1), Season::Summer);
        assert_eq!(season_at(12.0 * DAY_SECONDS), Season::Spring);
        assert_eq!((grace_days_left(0.0), grace_days_left(3.0 * DAY_SECONDS)), (3, 0));
    }
}
