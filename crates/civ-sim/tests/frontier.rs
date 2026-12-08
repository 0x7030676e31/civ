//! The cloud over the unknown, explorers and old places.

use civ_content::{job::Job, place::PlaceKind};
use civ_sim::{Sim, Tile, calendar::DAY_SECONDS};

fn run(sim: &mut Sim, seconds: f64) {
    let until = sim.elapsed + seconds;

    while sim.elapsed < until {
        sim.step();
    }
}

/// How many squares have been seen, within a good way of the camp.
fn seen(sim: &Sim) -> usize {
    let (column, row) = (sim.site.x.div_euclid(8), sim.site.y.div_euclid(8));

    (-40..=40)
        .flat_map(|dy| (-40..=40).map(move |dx| (column + dx, row + dy)))
        .filter(|&(column, row)| sim.frontier.cell(column, row))
        .count()
}

#[test]
fn a_founding_sees_its_surroundings_and_little_else() {
    let sim = Sim::new("civ");

    assert!(sim.frontier.knows(sim.site));
    assert!(sim.frontier.knows(sim.site.moved(25, 0)));
    assert!(!sim.frontier.knows(sim.site.moved(80, 0)));
}

#[test]
fn every_world_holds_the_places_the_ages_will_ask_for() {
    for seed in ["civ", "shore", "tide"] {
        let sim = Sim::new(seed);
        let far = |kind: PlaceKind| sim.frontier.places.iter().any(|place| place.kind == kind);

        assert!(far(PlaceKind::Ruin) && far(PlaceKind::Barrow), "{seed}");
        assert_eq!(sim.frontier.places, Sim::new(seed).frontier.places);
    }
}

#[test]
fn explorers_lift_the_cloud_and_say_what_they_sight() {
    let mut sim = Sim::new("civ");

    for villager in &mut sim.people {
        villager.job = Job::Explorer;
    }

    sim.stock.berries = 3000.0;

    let before = seen(&sim);
    let mut sighted = false;

    for _ in 0..8 {
        run(&mut sim, DAY_SECONDS / 4.0);
        sighted |= sim
            .news
            .iter()
            .any(|news| news.text.starts_with("Something has been sighted"));
    }

    assert!(seen(&sim) > before + 60, "{} from {before}", seen(&sim));
    assert!(sighted);
}

#[test]
fn a_save_keeps_what_has_been_seen() {
    let mut sim = Sim::new("civ");

    for villager in &mut sim.people {
        villager.job = Job::Explorer;
    }

    run(&mut sim, 120.0);

    let loaded = Sim::load(&sim.save()).expect("it loads");

    assert_eq!(seen(&loaded), seen(&sim));
    assert_eq!(loaded.frontier.places, sim.frontier.places);
    assert_eq!(loaded.clearings(), sim.clearings());
    assert!(loaded.frontier.knows(Tile::new(sim.site.x, sim.site.y)));
}
