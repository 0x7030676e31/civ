//! Learning a trade by doing it. A villager's level is what their seconds of work come to, held back by what
//! the age allows; it makes them quicker, now and then brings home more, and lets an explorer see farther.

use civ_content::age::Age;

/// The word for each level, from the first.
const TITLES: [&str; 10] = [
    "Novice",
    "Apprentice",
    "Journeyman",
    "Skilled",
    "Adept",
    "Expert",
    "Master",
    "Grand master",
    "Sage",
    "Legend",
];
/// Seconds of work needed to reach each level.
const REACH: [f64; 10] = [
    0.0, 300.0, 800.0, 1600.0, 2700.0, 4200.0, 6200.0, 8800.0, 12000.0, 16000.0,
];
/// Each level past the first makes work this much faster, and gives this much more chance of an extra load.
pub(crate) const SPEED: f64 = 0.07;
pub(crate) const EXTRA: f64 = 0.09;
/// Explorers see one more tile for each this many levels past the first.
pub(crate) const SIGHT: u8 = 2;

pub fn title(level: u8) -> &'static str {
    TITLES[usize::from(level.clamp(1, 10) - 1)]
}

/// The highest level that can be reached in an age: two more with each.
pub fn cap(age: Age) -> u8 {
    (3 + 2 * age as u8).min(10)
}

/// The level that so much work comes to.
pub fn level_of(experience: f64, cap: u8) -> u8 {
    let reached = REACH.iter().take_while(|&&needed| experience >= needed).count();

    (reached as u8).clamp(1, cap)
}

/// How far on towards the next level, from 0 to 1; none when held back or at the top.
pub fn progress(experience: f64, cap: u8) -> Option<f64> {
    let level = level_of(experience, cap);
    let next = REACH.get(usize::from(level)).filter(|_| level < cap)?;
    let from = REACH[usize::from(level - 1)];

    Some(((experience - from) / (next - from)).clamp(0.0, 1.0))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn work_raises_a_level_up_to_what_the_age_allows() {
        assert_eq!(level_of(0.0, 3), 1);
        assert_eq!(level_of(299.0, 3), 1);
        assert_eq!(level_of(300.0, 3), 2);
        assert_eq!(level_of(5000.0, cap(Age::Embers)), 3);
        assert_eq!(level_of(5000.0, cap(Age::Bronze)), 6);
        assert_eq!(progress(550.0, 3), Some(0.5));
        assert_eq!(progress(900.0, 3), None);
    }
}
