//! Animals, hunting and what is left of the dead.

use civ_content::{animal::Species, job::Job};
use civ_sim::{Command, Sim, Tile, calendar::DAY_SECONDS, wildlife::Life};

fn run(sim: &mut Sim, seconds: f64) {
    let until = sim.elapsed + seconds;

    while sim.elapsed < until {
        sim.step();
    }
}

fn of(sim: &Sim, species: Species) -> usize {
    sim.wild
        .animals
        .iter()
        .filter(|animal| animal.species == species)
        .count()
}

/// Lays an animal dead right beside the camp, as if of its own accord, and leaves no other.
fn lay_dead(sim: &mut Sim, meat: u32) -> u32 {
    let at = sim.site.moved(4, 4);
    let mut body = sim.wild.animals.first().expect("there are animals").clone();
    let until = sim.elapsed + DAY_SECONDS;

    body.walker = civ_sim::walker::Walker::new(at, 10.0);
    body.life = Life::Body { meat, until };

    let id = body.id;

    sim.wild.animals = vec![body];

    id
}

fn life(sim: &Sim, id: u32) -> Life {
    sim.wild
        .animals
        .iter()
        .find(|animal| animal.id == id)
        .expect("it is not forgotten")
        .life
}

#[test]
fn the_camp_has_its_own_animals_and_the_country_about_it_is_peopled() {
    let sim = Sim::new("civ");

    assert_eq!(of(&sim, Species::Chicken), 5);
    assert!(of(&sim, Species::Sheep) >= 5);
    assert!(sim.wild.animals.len() > 15, "{}", sim.wild.animals.len());
}

#[test]
fn a_body_left_alone_becomes_bones_then_nothing_and_another_takes_its_place() {
    let mut sim = Sim::new("civ");
    let id = lay_dead(&mut sim, 6);

    run(&mut sim, DAY_SECONDS * 1.1);
    assert!(matches!(life(&sim, id), Life::Bones { .. }));

    run(&mut sim, DAY_SECONDS * 1.1);
    assert!(matches!(life(&sim, id), Life::Gone { .. }));

    run(&mut sim, DAY_SECONDS * 3.1);
    assert_eq!(life(&sim, id), Life::Alive);
}

#[test]
fn a_hunter_strips_a_body_found_dead_and_leaves_the_bones() {
    let mut sim = Sim::new("civ");
    let id = lay_dead(&mut sim, 6);

    for villager in &mut sim.people {
        villager.job = Job::Idle;
    }

    sim.people[0].job = Job::Hunter;
    sim.stock.meat = 0.0;
    run(&mut sim, 90.0);

    assert!(
        matches!(life(&sim, id), Life::Bones { .. }),
        "{:?}",
        life(&sim, id)
    );
    assert!(sim.stock.meat > 5.0, "{}", sim.stock.meat);
}

#[test]
fn hunters_bring_meat_home() {
    let mut sim = Sim::new("civ");

    for villager in &mut sim.people {
        villager.job = Job::Hunter;
    }

    run(&mut sim, DAY_SECONDS);

    assert!(sim.stock.meat > 0.0);
}

#[test]
fn the_country_being_watched_comes_to_life_and_is_forgotten_when_left() {
    let mut sim = Sim::new("civ");
    let far = sim.site.moved(400, 0);
    let near = |sim: &Sim, tile: Tile| {
        sim.wild
            .animals
            .iter()
            .filter(|animal| (animal.walker.tile().x - tile.x).abs() < 60)
            .count()
    };
    let before = sim.wild.animals.len();

    assert_eq!(near(&sim, far), 0);

    sim.apply(Command::Watch { tile: far })
        .expect("one may look anywhere");
    run(&mut sim, 5.0);
    assert!(near(&sim, far) > 0);

    sim.apply(Command::Watch { tile: sim.site })
        .expect("one may look anywhere");
    sim.apply(Command::Watch {
        tile: sim.site.moved(-400, 0),
    })
    .expect("one may look anywhere");
    run(&mut sim, 5.0);

    assert_eq!(near(&sim, far), 0);
    assert!(sim.wild.animals.len() >= before);
}

#[test]
fn a_save_from_before_there_were_animals_is_given_them() {
    let sim = Sim::new("civ");
    let mut written: serde_json::Value = serde_json::from_str(&sim.save()).expect("it is JSON");

    written["state"]
        .as_object_mut()
        .expect("the state")
        .remove("wild");

    let loaded = Sim::load(&written.to_string()).expect("it loads");

    assert_eq!(loaded.wild.animals.len(), sim.wild.animals.len());
}
