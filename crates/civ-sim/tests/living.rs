//! Food, storage, crops, nights and newcomers.

use civ_content::{building::Surface, job::Job, season::Season};
use civ_sim::{
    Command, Good, Sim,
    calendar::{self, DAY_SECONDS},
    save::LoadError,
    sky::Weather,
};

fn run_until(sim: &mut Sim, seconds: f64) {
    while sim.elapsed < seconds {
        sim.step();
    }
}

#[test]
fn food_is_eaten_and_also_brought_in() {
    let mut sim = Sim::new("civ");
    let before = sim.stock.food();

    run_until(&mut sim, 150.0);

    // A morning's work: berries, fish or wheat came in, and meals were taken.
    assert!(sim.stock.food() < before + 60.0);
    assert!(sim.stock.berries > 0.0 || sim.stock.fish > 0.0);
    assert!(sim.hunger.abs() < 1e-9);
}

#[test]
fn the_camp_has_room_for_only_so_much() {
    let sim = Sim::new("civ");

    // The campfire keeps 40 of everything, the woodpile 40 more wood, the storehouse 120 wheat.
    assert!((sim.room(Good::Wood) - 80.0).abs() < 1e-9);
    assert!((sim.room(Good::Stone) - 40.0).abs() < 1e-9);
    assert!((sim.room(Good::Wheat) - 160.0).abs() < 1e-9);
}

#[test]
fn nothing_spoils_in_the_days_of_grace_and_what_has_no_room_spoils_after() {
    let mut sim = Sim::new("civ");

    sim.people.clear();
    sim.stock.stone = 200.0;
    run_until(&mut sim, DAY_SECONDS);
    assert!((sim.stock.stone - 200.0).abs() < 1e-9);

    run_until(&mut sim, 4.0 * DAY_SECONDS);
    assert!(sim.stock.stone < 180.0, "still {}", sim.stock.stone);
    assert!(sim.stock.stone >= 40.0);
}

#[test]
fn people_sleep_at_night_and_are_up_by_day() {
    let mut sim = Sim::new("civ");

    // Founded at seven; by half past eleven at night everyone is in.
    run_until(&mut sim, 16.5 / 24.0 * DAY_SECONDS);
    assert!(sim.people.iter().all(|villager| villager.indoors.is_some()));

    run_until(&mut sim, DAY_SECONDS + 1.0 / 24.0 * DAY_SECONDS);
    assert!(sim.people.iter().all(|villager| villager.indoors.is_none()));
}

#[test]
fn without_food_people_leave_but_not_during_grace() {
    let mut sim = Sim::new("civ");

    // Nobody gathers, so that the stores stay empty.
    for villager in &mut sim.people {
        villager.job = Job::Idle;
    }

    sim.stock.berries = 0.0;
    sim.stock.grain = 0.0;
    run_until(&mut sim, 2.0 * DAY_SECONDS);
    assert_eq!(sim.people.len(), 8);

    // News fades, so it is watched for as it comes.
    let mut told = false;

    while sim.elapsed < 6.0 * DAY_SECONDS {
        sim.step();
        told |= sim.news.iter().any(|news| news.text.contains("has left"));
    }

    assert!(sim.people.len() < 8 && told);
}

#[test]
fn wheat_ripens_and_the_farmer_brings_it_in() {
    let mut sim = Sim::new("civ");
    let mut harvested = false;

    for _ in 0..(2 * 6000) {
        sim.step();
        harvested |= sim
            .people
            .iter()
            .any(|villager| villager.load.is_some_and(|load| load.good == Good::Wheat));
    }

    assert!(harvested, "no wheat was carried in two days");
}

#[test]
fn with_beds_and_food_to_spare_newcomers_arrive() {
    let mut sim = Sim::new("civ");

    sim.stock.grain = 150.0;
    // Past midday of the first day.
    run_until(&mut sim, 7.0 / 24.0 * DAY_SECONDS);

    assert_eq!(sim.people.len(), 9, "one bed was free");
}

#[test]
fn a_camp_left_alone_gets_through_its_first_year() {
    for seed in ["civ", "alpha", "river"] {
        let mut sim = Sim::new(seed);

        run_until(&mut sim, 12.0 * DAY_SECONDS);

        assert_eq!(calendar::season_at(sim.elapsed), Season::Spring);
        assert!(sim.people.len() >= 4, "{seed}: only {} left", sim.people.len());
    }
}

#[test]
fn a_saved_run_goes_on_exactly_as_if_it_had_never_stopped() {
    let mut sim = Sim::new("civ");

    // Far enough for sites, loads, claims, felled trees and news to exist.
    let surface = Surface::TroddenPath;

    for dx in -8..8 {
        let tile = sim.site.moved(dx, 9);
        let _ = sim.apply(Command::Pave { surface, tile });
    }

    run_until(&mut sim, 130.0);

    let saved = sim.save();
    let mut loaded = Sim::load(&saved).expect("a fresh save");

    assert_eq!(loaded.save(), saved);

    run_until(&mut sim, 500.0);
    run_until(&mut loaded, 500.0);

    assert!(loaded.save() == sim.save(), "the two runs parted ways");
}

#[test]
fn a_damaged_or_foreign_save_is_refused() {
    assert_eq!(Sim::load("not a save").err(), Some(LoadError::Damaged));
    assert_eq!(Sim::load("{\"version\":99}").err(), Some(LoadError::OtherVersion));
}

#[test]
fn the_weather_changes_with_the_seasons_and_snow_waits_for_winter() {
    let mut sim = Sim::new("civ");
    let mut seen = Vec::new();

    for _ in 0..12 * 6000 {
        sim.step();

        let snowing = sim.sky.weather == Weather::Snow;

        assert!(!snowing || sim.season() == Season::Winter);

        if !seen.contains(&sim.sky.weather.name()) {
            seen.push(sim.sky.weather.name());
        }
    }

    assert!(seen.len() >= 5, "only {seen:?}");
}
